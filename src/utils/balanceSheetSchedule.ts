import {
  BankAccount,
  SavingsGoal,
  DebtAccount,
  BalanceSheetSection,
  CustomBalanceSheetItem,
  Transaction,
} from '../types';
import { DEBT_CATEGORY_LABELS } from './debt';

export const STANDARD_BALANCE_SHEET_LABELS: Record<BalanceSheetSection, string[]> = {
  current_asset: [
    'CASH',
    'CASH AT BANK',
    'MARKETABLE SECURITIES',
    'ACCOUNTS RECEIVABLE',
    'NOTES RECEIVABLE SHORT-TERM',
    'SHORT-TERM INVESTMENTS',
    'INVENTORY (RAW MATERIALS, WORK IN PROGRESS, FINISHED GOODS)',
    'PREPAID EXPENSES',
    'DEBTORS',
    'INCOME TAXES RECEIVABLES',
    'SALARY ADVANCE',
    'INTEREST RECEIVABLES',
    'SHORT TERM LOANS',
    'ADVANCES TO EMPLOYEES',
    'ADVANCES TO VENDORS',
    'DEFERRED INCOME TAXES',
  ],
  non_current_asset: [
    'PROPERTY',
    'PLANT',
    'MACHINERY',
    'LAND',
    'BUILDING',
    'FURNITURE',
    'VEHICLES',
    'GOLD & PRECIOUS METALS',
    'OFFICE EQUIPMENT',
    'COMPUTER EQUIPMENT',
    'LONG TERM RECEIVABLES',
    'NON MARKETABLE INVESTMENTS',
  ],
  intangible_asset: [
    'GOODWILL',
    'BRAND EQUITY',
  ],
  current_liability: [
    'CREDITORS',
    'ACCOUNTS PAYABLE',
    'WAGES PAYABLE',
    'UNEARNED REVENUE',
    'INTEREST PAYABLE',
    'TAXES PAYABLE',
    'CURRENT PORTION OF LONG TERM DEBT',
    'SHORT-TERM DEBT',
    'BANK OVERDRAFT',
    'OUTSTANDING EXPENSES',
    'DEFERRED REVENUES',
    'RENT PAYABLE',
    'TRADE PAYABLE',
    'SHORT-TERM PROVISIONS',
    'ACCRUED EXPENSES',
  ],
  non_current_liability: [
    'LONG-TERM DEBT',
    'CAPITAL LEASE',
    'BONDS PAYABLE',
    'LONG-TERM NOTES PAYABLE',
    'MORTGAGE PAYABLE',
    'PENSION LIABILITIES',
    'LOANS FROM SHAREHOLDERS',
    'DEFERRED TAXES LIABILITIES',
    'DEBENTURES',
    'LONG-TERM LEASE',
    'NOTES PAYABLE',
  ],
};

export const BALANCE_SHEET_SECTION_TITLES: Record<BalanceSheetSection, string> = {
  current_asset: 'CURRENT ASSETS',
  non_current_asset: 'NON-CURRENT ASSETS / FIXED ASSETS',
  intangible_asset: 'INTANGIBLE ASSETS',
  current_liability: 'CURRENT LIABILITIES',
  non_current_liability: 'NON-CURRENT LIABILITIES',
};

export interface BalanceSheetSubItem {
  id: string;
  name: string;
  detail?: string;
  amount: number;
  sourceType: 'cash' | 'bank' | 'investment' | 'goal' | 'debt' | 'custom';
  customItemId?: string;
}

export interface BalanceSheetScheduleEntry {
  key: string;
  section: BalanceSheetSection;
  label: string;
  liveAmount: number;
  customAmount: number;
  amount: number;
  sourceNote?: string;
  isCustomOnly?: boolean;
  customItemId?: string;
  subItems: BalanceSheetSubItem[];
}

export interface ComputedBalanceSheetSchedule {
  // Totals
  totalCash: number;
  totalChecking: number;
  totalSavings: number;
  totalInvestments: number;
  totalLiquidAssets: number;
  totalGoals: number;
  totalOtherBankAssets: number;
  totalCurrentAssets: number;
  totalNonCurrentAssets: number;
  totalIntangibleAssets: number;
  totalAssets: number;

  totalCurrentLiabilities: number;
  totalNonCurrentLiabilities: number;
  totalLiabilities: number;
  netWorth: number;
  isBalanced: boolean;
  debtToAssetRatio: number;

  // Structured Side-by-Side T-Report Schedule Lines
  currentAssetRows: BalanceSheetScheduleEntry[];
  nonCurrentAssetRows: BalanceSheetScheduleEntry[];
  intangibleAssetRows: BalanceSheetScheduleEntry[];
  currentLiabilityRows: BalanceSheetScheduleEntry[];
  nonCurrentLiabilityRows: BalanceSheetScheduleEntry[];

  // Detailed Annexures A & B
  assetsAnnexure: Array<{
    id: string;
    name: string;
    type: string;
    institution: string;
    ref: string;
    liquiditySpeed: string;
    amount: number;
    weight: number;
  }>;
  liabilitiesAnnexure: Array<{
    id: string;
    name: string;
    type: string;
    institution: string;
    ref: string;
    amount: number;
    creditLimit: number;
    utilizationRate: number;
    weight: number;
  }>;
}

export const normalizeBalanceSheetLabelKey = (label: string): string =>
  label
    .toUpperCase()
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

const normalizeLabelKey = normalizeBalanceSheetLabelKey;

const formatBankSubName = (acc: BankAccount): { name: string; detail?: string } => {
  const inst = (acc.institutionName || '').trim();
  const accName = (acc.accountName || inst || 'Account').trim();
  const firstWord = inst.split(/\s+/)[0]?.toLowerCase() || '';
  const hasInstInName = Boolean(firstWord && accName.toLowerCase().includes(firstWord));
  const last4 = acc.accountNumberLast4 ? `*${acc.accountNumberLast4}` : '';
  const hasLast4InName = Boolean(acc.accountNumberLast4 && accName.includes(acc.accountNumberLast4));

  if (!inst || hasInstInName) {
    return {
      name: accName,
      detail:
        inst && inst.toLowerCase() !== accName.toLowerCase()
          ? inst
          : !hasLast4InName && last4
          ? last4
          : acc.accountType.toUpperCase(),
    };
  }
  return {
    name: `${inst} — ${accName}`,
    detail: !hasLast4InName && last4 ? last4 : acc.accountType.toUpperCase(),
  };
};

export function buildBalanceSheetSchedule({
  bankAccounts = [],
  savingsGoals = [],
  debtAccounts = [],
  customItems = [],
}: {
  bankAccounts?: BankAccount[];
  savingsGoals?: SavingsGoal[];
  debtAccounts?: DebtAccount[];
  customItems?: CustomBalanceSheetItem[];
}): ComputedBalanceSheetSchedule {
  const assignedAssetIds = new Set<string>();

  // 1. Live Cash & Bank Assets (mutually exclusive)
  const cashAccounts = bankAccounts.filter((a) => {
    if (a.accountType === 'credit' || a.balance < 0) return false;
    const isCashExplicit = a.isCash || a.accountType === 'cash';
    const isCashByName =
      a.accountName.toLowerCase().includes('cash') &&
      a.accountType !== 'checking' &&
      a.accountType !== 'savings' &&
      a.accountType !== 'investment';
    if (isCashExplicit || isCashByName) {
      assignedAssetIds.add(a.id);
      return true;
    }
    return false;
  });

  const checkingAccounts = bankAccounts.filter((a) => {
    if (assignedAssetIds.has(a.id) || a.accountType === 'credit' || a.balance < 0) return false;
    if (a.accountType === 'checking' || a.accountName.toLowerCase().includes('checking')) {
      assignedAssetIds.add(a.id);
      return true;
    }
    return false;
  });

  const savingsBankAccounts = bankAccounts.filter((a) => {
    if (assignedAssetIds.has(a.id) || a.accountType === 'credit' || a.balance < 0) return false;
    if (a.accountType === 'savings' || a.accountName.toLowerCase().includes('savings')) {
      assignedAssetIds.add(a.id);
      return true;
    }
    return false;
  });

  const investmentAccounts = bankAccounts.filter((a) => {
    if (assignedAssetIds.has(a.id) || a.accountType === 'credit' || a.balance < 0) return false;
    if (a.accountType === 'investment') {
      assignedAssetIds.add(a.id);
      return true;
    }
    return false;
  });

  const otherDepositAccounts = bankAccounts.filter(
    (a) => !assignedAssetIds.has(a.id) && a.accountType !== 'credit' && a.balance > 0
  );

  const totalCash = cashAccounts.reduce((sum, a) => sum + Math.max(0, a.balance), 0);
  const totalChecking = checkingAccounts.reduce((sum, a) => sum + Math.max(0, a.balance), 0);
  const totalSavings = savingsBankAccounts.reduce((sum, a) => sum + Math.max(0, a.balance), 0);
  const totalInvestments = investmentAccounts.reduce((sum, a) => sum + Math.max(0, a.balance), 0);
  const totalOtherBankAssets = otherDepositAccounts.reduce((sum, a) => sum + a.balance, 0);
  const totalCashAtBank = totalChecking + totalSavings + totalOtherBankAssets;
  const totalLiquidAssets = totalCash + totalCashAtBank + totalInvestments;

  // Savings Goals Reserves
  const totalGoals = savingsGoals.reduce((sum, g) => sum + Math.max(0, g.currentAmount || 0), 0);

  // 2. Live Liabilities (Credit Accounts, Bank Overdrafts, Debt Accounts)
  const creditCardBankAccounts = bankAccounts.filter((a) => a.accountType === 'credit');
  const overdraftBankAccounts = bankAccounts.filter((a) => a.accountType !== 'credit' && a.balance < 0);
  const creditAccountIds = new Set([
    ...creditCardBankAccounts.map((a) => a.id),
    ...overdraftBankAccounts.map((a) => a.id),
  ]);

  const bankCreditCardLiability = creditCardBankAccounts.reduce(
    (sum, a) => sum + Math.max(0, Math.abs(a.balance)),
    0
  );
  const liveBankOverdraft = overdraftBankAccounts.reduce((sum, a) => sum + Math.abs(a.balance), 0);

  const unlinkedDebtAccounts = debtAccounts.filter(
    (d) =>
      d.balance > 0 &&
      (!d.linkedBankAccountId || !creditAccountIds.has(d.linkedBankAccountId))
  );

  const unlinkedCardDebts = unlinkedDebtAccounts.filter((d) => d.category === 'credit_card');
  const unlinkedMortgageDebts = unlinkedDebtAccounts.filter((d) => d.category === 'mortgage');
  const unlinkedOtherLoans = unlinkedDebtAccounts.filter(
    (d) => d.category !== 'credit_card' && d.category !== 'mortgage'
  );

  const liveShortTermDebt =
    bankCreditCardLiability + unlinkedCardDebts.reduce((sum, d) => sum + d.balance, 0);
  const liveMortgageDebt = unlinkedMortgageDebts.reduce((sum, d) => sum + d.balance, 0);
  const liveLongTermDebt = unlinkedOtherLoans.reduce((sum, d) => sum + d.balance, 0);

  const cashAtBankAccounts = [...checkingAccounts, ...savingsBankAccounts, ...otherDepositAccounts];

  const shortTermDebtSubItems: BalanceSheetSubItem[] = [
    ...creditCardBankAccounts.map((cr) => {
      const formatted = formatBankSubName(cr);
      return {
        id: `sub_cr_${cr.id}`,
        name: formatted.name,
        detail: formatted.detail,
        amount: Math.max(0, Math.abs(cr.balance)),
        sourceType: 'debt' as const,
      };
    }),
    ...unlinkedCardDebts.map((d) => ({
      id: `sub_debt_${d.id}`,
      name: d.name,
      detail: `${d.lender}${d.apr ? ` · ${d.apr.toFixed(2)}% APR` : ''}`,
      amount: d.balance,
      sourceType: 'debt' as const,
    })),
  ];

  // Map live values + itemized subItems onto standard schedule labels
  const liveValuesBySectionAndKey: Record<
    BalanceSheetSection,
    Record<string, { amount: number; note: string; subItems: BalanceSheetSubItem[] }>
  > = {
    current_asset: {
      CASH: {
        amount: totalCash,
        note: cashAccounts.length > 0 ? `${cashAccounts.length} cash wallet(s)` : 'Cash wallets',
        subItems: cashAccounts.map((c) => ({
          id: `sub_cash_${c.id}`,
          name: c.accountName,
          detail: c.institutionName || 'Physical Cash',
          amount: Math.max(0, c.balance),
          sourceType: 'cash' as const,
        })),
      },
      'CASH AT BANK': {
        amount: totalCashAtBank,
        note: `${cashAtBankAccounts.length} bank account(s)`,
        subItems: cashAtBankAccounts.map((b) => {
          const formatted = formatBankSubName(b);
          return {
            id: `sub_bank_${b.id}`,
            name: formatted.name,
            detail: formatted.detail,
            amount: Math.max(0, b.balance),
            sourceType: 'bank' as const,
          };
        }),
      },
      'MARKETABLE SECURITIES': {
        amount: totalInvestments,
        note:
          investmentAccounts.length > 0
            ? `${investmentAccounts.length} investment account(s)`
            : '',
        subItems: investmentAccounts.map((inv) => {
          const formatted = formatBankSubName(inv);
          return {
            id: `sub_inv_${inv.id}`,
            name: formatted.name,
            detail: formatted.detail,
            amount: Math.max(0, inv.balance),
            sourceType: 'investment' as const,
          };
        }),
      },
    },
    non_current_asset: {},
    intangible_asset: {},
    current_liability: {
      'SHORT-TERM DEBT': {
        amount: liveShortTermDebt,
        note:
          shortTermDebtSubItems.length > 0
            ? `${shortTermDebtSubItems.length} credit account(s)`
            : '',
        subItems: shortTermDebtSubItems,
      },
      'BANK OVERDRAFT': {
        amount: liveBankOverdraft,
        note:
          overdraftBankAccounts.length > 0
            ? `${overdraftBankAccounts.length} overdraft account(s)`
            : '',
        subItems: overdraftBankAccounts.map((od) => {
          const formatted = formatBankSubName(od);
          return {
            id: `sub_od_${od.id}`,
            name: `${formatted.name} (Overdraft)`,
            detail: formatted.detail,
            amount: Math.abs(od.balance),
            sourceType: 'debt' as const,
          };
        }),
      },
    },
    non_current_liability: {
      'LONG-TERM DEBT': {
        amount: liveLongTermDebt,
        note:
          unlinkedOtherLoans.length > 0
            ? `${unlinkedOtherLoans.length} loan account(s)`
            : '',
        subItems: unlinkedOtherLoans.map((d) => ({
          id: `sub_ltd_${d.id}`,
          name: d.name,
          detail: `${d.lender}${d.apr ? ` · ${d.apr.toFixed(2)}% APR` : ''}`,
          amount: d.balance,
          sourceType: 'debt' as const,
        })),
      },
      'MORTGAGE PAYABLE': {
        amount: liveMortgageDebt,
        note:
          unlinkedMortgageDebts.length > 0
            ? `${unlinkedMortgageDebts.length} mortgage(s)`
            : '',
        subItems: unlinkedMortgageDebts.map((d) => ({
          id: `sub_mort_${d.id}`,
          name: d.name,
          detail: `${d.lender}${d.apr ? ` · ${d.apr.toFixed(2)}% APR` : ''}`,
          amount: d.balance,
          sourceType: 'debt' as const,
        })),
      },
    },
  };

  const buildSectionRows = (
    section: BalanceSheetSection,
    extraLiveRows: BalanceSheetScheduleEntry[] = []
  ): BalanceSheetScheduleEntry[] => {
    const standardLabels = STANDARD_BALANCE_SHEET_LABELS[section];
    const standardKeySet = new Set(standardLabels.map(normalizeLabelKey));
    const sectionCustomItems = customItems.filter((item) => item.section === section);

    const rows: BalanceSheetScheduleEntry[] = standardLabels.map((label) => {
      const nKey = normalizeLabelKey(label);
      const liveEntry = liveValuesBySectionAndKey[section][nKey];
      const matchingCustom = sectionCustomItems.filter(
        (ci) => normalizeLabelKey(ci.label) === nKey
      );
      const customSum = matchingCustom.reduce((s, ci) => s + (Number(ci.amount) || 0), 0);
      const liveAmount = liveEntry?.amount || 0;
      const liveSubItems = liveEntry?.subItems || [];

      const activeCustom = matchingCustom.filter((ci) => (Number(ci.amount) || 0) > 0);
      const hasNamedCustomSub =
        activeCustom.some((ci) => Boolean(ci.subLabel || ci.notes)) ||
        activeCustom.length > 1 ||
        (liveSubItems.length > 0 && activeCustom.length > 0);

      const customSubItems: BalanceSheetSubItem[] = hasNamedCustomSub
        ? activeCustom.map((ci, idx) => ({
            id: `sub_custom_${ci.id}`,
            name: ci.subLabel?.trim() || ci.notes?.trim() || `Manual Entry ${idx + 1}`,
            detail: ci.subLabel && ci.notes ? ci.notes : 'Manual entry',
            amount: Number(ci.amount) || 0,
            sourceType: 'custom' as const,
            customItemId: ci.id,
          }))
        : [];

      const combinedSubItems = [...liveSubItems, ...customSubItems];
      const combinedNote =
        liveAmount > 0 && customSum > 0
          ? `${liveEntry?.note || 'Live accounts'} + ${activeCustom.length} manual`
          : liveAmount > 0
          ? liveEntry?.note
          : activeCustom.length > 1
          ? `${activeCustom.length} entries`
          : activeCustom.length === 1 && activeCustom[0].subLabel
          ? '1 entry'
          : undefined;

      return {
        key: `${section}:${nKey}`,
        section,
        label,
        liveAmount,
        customAmount: customSum,
        amount: liveAmount + customSum,
        sourceNote: combinedNote,
        customItemId: matchingCustom[0]?.id,
        subItems: combinedSubItems,
      };
    });

    extraLiveRows.forEach((extra) => {
      rows.push(extra);
    });

    // Group custom user labels that do not match standard template labels by normalized label
    const customGroups = new Map<string, { displayLabel: string; items: CustomBalanceSheetItem[] }>();
    sectionCustomItems
      .filter((ci) => !standardKeySet.has(normalizeLabelKey(ci.label)))
      .forEach((ci) => {
        const key = normalizeLabelKey(ci.label);
        const existing = customGroups.get(key);
        if (existing) {
          existing.items.push(ci);
        } else {
          customGroups.set(key, { displayLabel: ci.label.toUpperCase(), items: [ci] });
        }
      });

    customGroups.forEach((group, nKey) => {
      const total = group.items.reduce((s, ci) => s + (Number(ci.amount) || 0), 0);
      const showCustomSub =
        group.items.length > 1 || group.items.some((ci) => Boolean(ci.subLabel || ci.notes));

      rows.push({
        key: `${section}:custom:${nKey}`,
        section,
        label: group.displayLabel,
        liveAmount: 0,
        customAmount: total,
        amount: total,
        sourceNote:
          group.items.length > 1
            ? `${group.items.length} entries`
            : group.items[0]?.notes || 'Custom entry',
        isCustomOnly: true,
        customItemId: group.items[0]?.id,
        subItems: showCustomSub
          ? group.items.map((ci, idx) => ({
              id: `sub_custom_${ci.id}`,
              name: ci.subLabel?.trim() || ci.notes?.trim() || `${group.displayLabel} #${idx + 1}`,
              detail: ci.subLabel && ci.notes ? ci.notes : 'Custom entry',
              amount: Number(ci.amount) || 0,
              sourceType: 'custom' as const,
              customItemId: ci.id,
            }))
          : [],
      });
    });

    return rows;
  };

  const extraGoalsRows: BalanceSheetScheduleEntry[] =
    totalGoals > 0
      ? [
          {
            key: 'non_current_asset:SAVINGS_GOALS',
            section: 'non_current_asset',
            label: 'SAVINGS GOALS & CAPITAL RESERVES',
            liveAmount: totalGoals,
            customAmount: 0,
            amount: totalGoals,
            sourceNote: `${savingsGoals.length} active goal(s)`,
            subItems: savingsGoals
              .filter((g) => (g.currentAmount || 0) > 0)
              .map((g) => ({
                id: `sub_goal_${g.id}`,
                name: g.title,
                detail: g.category,
                amount: Math.max(0, g.currentAmount || 0),
                sourceType: 'goal' as const,
              })),
          },
        ]
      : [];

  const currentAssetRows = buildSectionRows('current_asset');
  const nonCurrentAssetRows = buildSectionRows('non_current_asset', extraGoalsRows);
  const intangibleAssetRows = buildSectionRows('intangible_asset');
  const currentLiabilityRows = buildSectionRows('current_liability');
  const nonCurrentLiabilityRows = buildSectionRows('non_current_liability');

  const totalCurrentAssets = currentAssetRows.reduce((s, r) => s + r.amount, 0);
  const totalNonCurrentAssets = nonCurrentAssetRows.reduce((s, r) => s + r.amount, 0);
  const totalIntangibleAssets = intangibleAssetRows.reduce((s, r) => s + r.amount, 0);
  const totalAssets = totalCurrentAssets + totalNonCurrentAssets + totalIntangibleAssets;

  const totalCurrentLiabilities = currentLiabilityRows.reduce((s, r) => s + r.amount, 0);
  const totalNonCurrentLiabilities = nonCurrentLiabilityRows.reduce((s, r) => s + r.amount, 0);
  const totalLiabilities = totalCurrentLiabilities + totalNonCurrentLiabilities;

  const netWorth = totalAssets - totalLiabilities;
  const isBalanced = Math.abs(totalAssets - (totalLiabilities + netWorth)) < 0.01;
  const debtToAssetRatio = totalAssets > 0 ? (totalLiabilities / totalAssets) * 100 : 0;

  // Build Annexure A (All populated assets: Bank Accounts, Goals & Custom Assets)
  const assetsAnnexure: ComputedBalanceSheetSchedule['assetsAnnexure'] = [];

  cashAccounts.forEach((c) => {
    assetsAnnexure.push({
      id: c.id,
      name: c.accountName,
      type: 'Cash in Hand (Current Asset)',
      institution: c.institutionName || 'Self / Pocket Currency',
      ref: c.accountNumberLast4 || 'CASH',
      liquiditySpeed: 'Immediate Cash',
      amount: Math.max(0, c.balance),
      weight: totalAssets > 0 ? (Math.max(0, c.balance) / totalAssets) * 100 : 0,
    });
  });

  checkingAccounts.forEach((chk) => {
    assetsAnnexure.push({
      id: chk.id,
      name: chk.accountName,
      type: 'Cash at Bank (Checking)',
      institution: chk.institutionName || 'Commercial Bank',
      ref: `*${chk.accountNumberLast4 || '0000'}`,
      liquiditySpeed: 'Instant / Debit Card',
      amount: Math.max(0, chk.balance),
      weight: totalAssets > 0 ? (Math.max(0, chk.balance) / totalAssets) * 100 : 0,
    });
  });

  savingsBankAccounts.forEach((s) => {
    assetsAnnexure.push({
      id: s.id,
      name: s.accountName,
      type: 'Cash at Bank (Savings)',
      institution: s.institutionName || 'Savings Institution',
      ref: `*${s.accountNumberLast4 || '0000'}`,
      liquiditySpeed: '1 Business Day ACH',
      amount: Math.max(0, s.balance),
      weight: totalAssets > 0 ? (Math.max(0, s.balance) / totalAssets) * 100 : 0,
    });
  });

  investmentAccounts.forEach((inv) => {
    assetsAnnexure.push({
      id: inv.id,
      name: inv.accountName,
      type: 'Marketable Securities / Investments',
      institution: inv.institutionName || 'Brokerage',
      ref: `*${inv.accountNumberLast4 || '0000'}`,
      liquiditySpeed: 'T+1 Market Settlement',
      amount: Math.max(0, inv.balance),
      weight: totalAssets > 0 ? (Math.max(0, inv.balance) / totalAssets) * 100 : 0,
    });
  });

  otherDepositAccounts.forEach((o) => {
    assetsAnnexure.push({
      id: o.id,
      name: o.accountName,
      type: 'Cash at Bank (Other Deposit)',
      institution: o.institutionName || 'Financial Institution',
      ref: `*${o.accountNumberLast4 || '0000'}`,
      liquiditySpeed: 'Standard Clearing',
      amount: o.balance,
      weight: totalAssets > 0 ? (o.balance / totalAssets) * 100 : 0,
    });
  });

  savingsGoals.forEach((g) => {
    const val = Math.max(0, g.currentAmount || 0);
    assetsAnnexure.push({
      id: g.id,
      name: `Savings Reserve: ${g.title}`,
      type: `Capital Reserve (${g.category})`,
      institution: 'Dedicated Target Vault',
      ref: `GOAL-${g.id.slice(-4)}`,
      liquiditySpeed: 'Earmarked Reserve',
      amount: val,
      weight: totalAssets > 0 ? (val / totalAssets) * 100 : 0,
    });
  });

  customItems
    .filter(
      (ci) =>
        (ci.section === 'current_asset' ||
          ci.section === 'non_current_asset' ||
          ci.section === 'intangible_asset') &&
        Number(ci.amount) > 0
    )
    .forEach((ci) => {
      const amt = Number(ci.amount) || 0;
      assetsAnnexure.push({
        id: `custom_asset_${ci.id}`,
        name: ci.subLabel?.trim() ? `${ci.label} — ${ci.subLabel.trim()}` : ci.label,
        type: BALANCE_SHEET_SECTION_TITLES[ci.section],
        institution: ci.notes?.trim() || 'Custom Asset Valuation',
        ref: 'CUSTOM',
        liquiditySpeed:
          ci.section === 'current_asset'
            ? 'Current Asset'
            : ci.section === 'intangible_asset'
            ? 'Intangible Asset'
            : 'Fixed / Non-Current',
        amount: amt,
        weight: totalAssets > 0 ? (amt / totalAssets) * 100 : 0,
      });
    });

  // Build Annexure B (All populated liabilities)
  const liabilitiesAnnexure: ComputedBalanceSheetSchedule['liabilitiesAnnexure'] = [];

  creditCardBankAccounts.forEach((cr) => {
    const owed = Math.max(0, Math.abs(cr.balance));
    const linkedDebt = debtAccounts.find((d) => d.linkedBankAccountId === cr.id);
    const estimatedLimit = linkedDebt?.creditLimit || 5000;
    liabilitiesAnnexure.push({
      id: cr.id,
      name: cr.accountName,
      type: 'Short-Term Debt (Credit Card)',
      institution: cr.institutionName || 'Credit Issuer',
      ref: `*${cr.accountNumberLast4 || '0000'}`,
      amount: owed,
      creditLimit: estimatedLimit,
      utilizationRate: estimatedLimit > 0 ? (owed / estimatedLimit) * 100 : 0,
      weight: totalLiabilities > 0 ? (owed / totalLiabilities) * 100 : 0,
    });
  });

  overdraftBankAccounts.forEach((od) => {
    const owed = Math.abs(od.balance);
    liabilitiesAnnexure.push({
      id: od.id,
      name: `${od.accountName} (Overdraft)`,
      type: 'Bank Overdraft (Current Liability)',
      institution: od.institutionName || 'Commercial Bank',
      ref: `*${od.accountNumberLast4 || '0000'}`,
      amount: owed,
      creditLimit: owed,
      utilizationRate: 100,
      weight: totalLiabilities > 0 ? (owed / totalLiabilities) * 100 : 0,
    });
  });

  unlinkedDebtAccounts.forEach((debt) => {
    const refCap = debt.creditLimit || debt.originalBalance || debt.balance;
    liabilitiesAnnexure.push({
      id: debt.id,
      name: debt.name,
      type: DEBT_CATEGORY_LABELS[debt.category] || 'Debt Obligation',
      institution: debt.lender || 'Lender',
      ref: `${debt.apr.toFixed(2)}% APR`,
      amount: debt.balance,
      creditLimit: refCap,
      utilizationRate: refCap > 0 ? (debt.balance / refCap) * 100 : 0,
      weight: totalLiabilities > 0 ? (debt.balance / totalLiabilities) * 100 : 0,
    });
  });

  customItems
    .filter(
      (ci) =>
        (ci.section === 'current_liability' || ci.section === 'non_current_liability') &&
        Number(ci.amount) > 0
    )
    .forEach((ci) => {
      const amt = Number(ci.amount) || 0;
      liabilitiesAnnexure.push({
        id: `custom_liab_${ci.id}`,
        name: ci.subLabel?.trim() ? `${ci.label} — ${ci.subLabel.trim()}` : ci.label,
        type: BALANCE_SHEET_SECTION_TITLES[ci.section],
        institution: ci.notes?.trim() || 'Manual Schedule Entry',
        ref: 'CUSTOM',
        amount: amt,
        creditLimit: amt,
        utilizationRate: 100,
        weight: totalLiabilities > 0 ? (amt / totalLiabilities) * 100 : 0,
      });
    });

  return {
    totalCash,
    totalChecking,
    totalSavings,
    totalInvestments,
    totalLiquidAssets,
    totalGoals,
    totalOtherBankAssets,
    totalCurrentAssets,
    totalNonCurrentAssets,
    totalIntangibleAssets,
    totalAssets,
    totalCurrentLiabilities,
    totalNonCurrentLiabilities,
    totalLiabilities,
    netWorth,
    isBalanced,
    debtToAssetRatio,
    currentAssetRows,
    nonCurrentAssetRows,
    intangibleAssetRows,
    currentLiabilityRows,
    nonCurrentLiabilityRows,
    assetsAnnexure,
    liabilitiesAnnexure,
  };
}

export interface MonthlyBalanceSheetPoint {
  monthKey: string;
  monthLabel: string;
  shortMonth: string;
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  assetToLiabilityRatio: number;
  hasLiabilities: boolean;
  debtToAssetPercent: number;
  monthlyAssetChange: number;
  monthlyLiabilityChange: number;
  monthlyNetWorthChange: number;
}

/**
 * Reconstructs month-end Balance Sheet snapshots (Total Assets, Total Liabilities, Net Worth,
 * and Asset-to-Liability Ratio) backward from the current live Balance Sheet using recorded
 * cashflow activity and debt principal paydown history.
 */
export function buildMonthlyBalanceSheetHistory({
  schedule,
  transactions = [],
  debtAccounts = [],
  monthsCount = 6,
  refDate = new Date(),
}: {
  schedule: ComputedBalanceSheetSchedule;
  transactions?: Transaction[];
  debtAccounts?: DebtAccount[];
  monthsCount?: number;
  refDate?: Date;
}): MonthlyBalanceSheetPoint[] {
  const safeMonths = Math.max(2, Math.min(24, monthsCount));

  // Total historical principal already paid across tracked debts (original - current)
  const totalDebtPrincipalReduced = debtAccounts.reduce(
    (sum, d) => sum + Math.max(0, (d.originalBalance || d.balance) - d.balance),
    0
  );

  // Average monthly non-tx debt paydown estimate over active window
  const debtPlans = debtAccounts
    .map((d) => {
      const reduced = Math.max(0, (d.originalBalance || d.balance) - d.balance);
      const created = d.createdAt || refDate.getTime() - 180 * 86400000;
      const activeMonths = Math.max(
        1,
        Math.min(18, Math.round((refDate.getTime() - created) / (30.4 * 86400000)))
      );
      return {
        createdAt: created,
        remainingHistoricalGap: reduced,
        monthlyStep: reduced / activeMonths,
      };
    })
    .filter((p) => p.remainingHistoricalGap > 0.01);

  // Build month descriptors from oldest to newest
  const months: Array<{
    monthKey: string;
    monthLabel: string;
    shortMonth: string;
    monthEndMs: number;
    income: number;
    expenses: number;
    explicitDebtPayoff: number;
  }> = [];

  for (let i = safeMonths - 1; i >= 0; i--) {
    const d = new Date(refDate.getFullYear(), refDate.getMonth() - i, 1);
    const y = d.getFullYear();
    const m = d.getMonth();
    const monthKey = `${y}-${String(m + 1).padStart(2, '0')}`;
    const shortMonth = d.toLocaleString('default', { month: 'short' });
    const monthLabel = d.toLocaleString('default', { month: 'short', year: '2-digit' });
    const monthEndMs = new Date(y, m + 1, 0, 23, 59, 59).getTime();

    let income = 0;
    let expenses = 0;
    let explicitDebtPayoff = 0;

    transactions.forEach((tx) => {
      if (!tx.date || !tx.date.startsWith(monthKey)) return;
      if (tx.category === 'Transfer & Adjustments') return;

      const isDebtPayment =
        tx.subCategory === 'Debt Payoff' || Boolean(tx.tags?.includes('debt-payoff'));

      if (tx.type === 'income') {
        income += tx.amount;
      } else if (isDebtPayment) {
        explicitDebtPayoff += tx.amount;
      } else {
        expenses += tx.amount;
      }
    });

    months.push({
      monthKey,
      monthLabel,
      shortMonth,
      monthEndMs,
      income,
      expenses,
      explicitDebtPayoff,
    });
  }

  // Walk backward from current live month-end balances to prior month ends
  const snapshots = new Array<{
    totalAssets: number;
    totalLiabilities: number;
  }>(months.length);

  let runningAssets = schedule.totalAssets;
  let runningLiabilities = schedule.totalLiabilities;
  let remainingAmortPool = totalDebtPrincipalReduced;

  snapshots[months.length - 1] = {
    totalAssets: runningAssets,
    totalLiabilities: runningLiabilities,
  };

  for (let idx = months.length - 1; idx > 0; idx--) {
    const currentM = months[idx];
    const prevMonthEndMs = months[idx - 1].monthEndMs;

    // Principal reduced during currentM from debt schedules + explicit debt payoff txs
    let scheduledAmortThisMonth = 0;
    debtPlans.forEach((p) => {
      if (prevMonthEndMs >= p.createdAt - 31 * 86400000 && p.remainingHistoricalGap > 0) {
        const step = Math.min(p.monthlyStep, p.remainingHistoricalGap);
        scheduledAmortThisMonth += step;
        p.remainingHistoricalGap -= step;
      }
    });

    const principalReduced = Math.min(
      remainingAmortPool + currentM.explicitDebtPayoff,
      Math.max(currentM.explicitDebtPayoff, scheduledAmortThisMonth)
    );
    remainingAmortPool = Math.max(0, remainingAmortPool - Math.max(0, principalReduced - currentM.explicitDebtPayoff));

    const netOperatingSavings = currentM.income - currentM.expenses;
    // Asset accumulation = operating savings minus principal directed to pay down debt
    const assetDeltaThisMonth = netOperatingSavings - principalReduced;

    runningAssets = Math.max(0, parseFloat((runningAssets - assetDeltaThisMonth).toFixed(2)));
    runningLiabilities = Math.max(0, parseFloat((runningLiabilities + principalReduced).toFixed(2)));

    snapshots[idx - 1] = {
      totalAssets: runningAssets,
      totalLiabilities: runningLiabilities,
    };
  }

  return months.map((m, idx) => {
    const snap = snapshots[idx];
    const prev = idx > 0 ? snapshots[idx - 1] : snap;
    const netWorth = parseFloat((snap.totalAssets - snap.totalLiabilities).toFixed(2));
    const prevNetWorth = parseFloat((prev.totalAssets - prev.totalLiabilities).toFixed(2));
    const hasLiabilities = snap.totalLiabilities > 0.01;
    const assetToLiabilityRatio = hasLiabilities
      ? parseFloat((snap.totalAssets / snap.totalLiabilities).toFixed(2))
      : 0;
    const debtToAssetPercent =
      snap.totalAssets > 0
        ? parseFloat(((snap.totalLiabilities / snap.totalAssets) * 100).toFixed(1))
        : 0;

    return {
      monthKey: m.monthKey,
      monthLabel: m.monthLabel,
      shortMonth: m.shortMonth,
      totalAssets: snap.totalAssets,
      totalLiabilities: snap.totalLiabilities,
      netWorth,
      assetToLiabilityRatio,
      hasLiabilities,
      debtToAssetPercent,
      monthlyAssetChange: idx > 0 ? parseFloat((snap.totalAssets - prev.totalAssets).toFixed(2)) : 0,
      monthlyLiabilityChange:
        idx > 0 ? parseFloat((snap.totalLiabilities - prev.totalLiabilities).toFixed(2)) : 0,
      monthlyNetWorthChange: idx > 0 ? parseFloat((netWorth - prevNetWorth).toFixed(2)) : 0,
    };
  });
}

export type ExpandedBalanceSheetDisplayRow =
  | { kind: 'head'; entry: BalanceSheetScheduleEntry }
  | {
      kind: 'subitem';
      parentEntry: BalanceSheetScheduleEntry;
      subItem: BalanceSheetSubItem;
      index: number;
    };

export function expandScheduleRowsWithSubItems(
  rows: BalanceSheetScheduleEntry[],
  showFullSchedule: boolean
): ExpandedBalanceSheetDisplayRow[] {
  const filtered = showFullSchedule ? rows : rows.filter((r) => r.amount > 0);
  const result: ExpandedBalanceSheetDisplayRow[] = [];

  filtered.forEach((entry) => {
    result.push({ kind: 'head', entry });
    if (entry.subItems && entry.subItems.length > 0) {
      entry.subItems.forEach((subItem, idx) => {
        if (subItem.amount > 0 || showFullSchedule) {
          result.push({
            kind: 'subitem',
            parentEntry: entry,
            subItem,
            index: idx + 1,
          });
        }
      });
    }
  });

  return result;
}


