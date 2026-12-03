import type { Account, Cents, Transaction } from "@/types/domain";
import { investmentFlowCategory, isInvestmentYield } from "./investments";
import { isInternalCardPayment, normalizeText } from "./transactions";

/**
 * How a transaction takes part in the personal cash flow. Only `income`,
 * `companyIncome`, `yield` and `expense` change the totals. Everything else is
 * a movement of the user's own money and must never inflate Entradas/Saídas.
 */
export type CashFlowKind =
  | "income"
  | "companyIncome"
  | "expense"
  | "yield"
  | "investmentApplication"
  | "investmentRedemption"
  | "internalTransfer"
  | "companyAccount"
  | "card";

export type CashFlowEntry = {
  transaction: Transaction;
  kind: CashFlowKind;
};

export type CashFlowContext = {
  accountsById: Map<string, Account>;
  internalIds: Set<string>;
  /** CNPJ roots (first 8 digits) of the user's own company accounts. */
  companyRoots: Set<string>;
  /**
   * Mercado Pago posts a reserve contribution as a positive "Dinheiro
   * reservado" credit plus an internal mirror debit. Those credits are
   * applications even though their bank sign is positive.
   */
  reserveApplicationIds: Set<string>;
};

export type CashFlowSummary = {
  income: Cents;
  expenses: Cents;
  balance: Cents;
  /**
   * Share of the period's cash flow that was kept. The base is the larger of
   * income and expenses: with a tiny income (say, a few cents of yield) a
   * pure income base would explode into a meaningless -14000%. The rate is
   * only defined once the income is at least 10% of the expenses, so the days
   * before the salary lands show nothing instead of a misleading negative
   * number. When defined, the value stays in [-100, 100] and still equals
   * (income - expenses) / income whenever income covers the expenses.
   */
  savingsRate?: number;
  /** Third-party income (Pix, salary, refunds). */
  externalIncome: Cents;
  /** Distributions from the user's own company into a personal account. */
  companyIncome: Cents;
  /** Interest, dividends and other investment earnings. */
  investmentYield: Cents;
  applications: Cents;
  redemptions: Cents;
  /** Positive means the period added money to investments. */
  netInvested: Cents;
  /** Redeemed money that left the investment system instead of being reinvested. */
  redemptionIncome: Cents;
};

const RESERVE_TEXT = /\b(?:dinheiro reservado|reservado)\b/;

/**
 * Minimum share of the expenses the income must cover before a savings rate is
 * meaningful. Before the salary lands the only income is usually a few cents of
 * yield, and dividing by it produces absurd percentages.
 */
const MIN_INCOME_SHARE_OF_EXPENSES = 0.1;

const digits = (value?: string | null) => (value ?? "").replace(/\D/g, "");

/** A CNPJ (14 digits) or the worker's own `personType` marks a company account. */
export function isCompanyAccount(account?: Account) {
  if (!account) return false;
  if (account.personType === "PJ") return true;
  return digits(account.taxNumber).length === 14;
}

function companyRoots(accounts: Account[]) {
  const roots = new Set<string>();

  for (const account of accounts) {
    if (!isCompanyAccount(account)) continue;

    const taxNumber = digits(account.taxNumber);
    if (taxNumber.length === 14) roots.add(taxNumber.slice(0, 8));
  }

  return roots;
}

function findReserveApplicationIds(
  transactions: Transaction[],
  internalIds: Set<string>,
) {
  const applications = new Set<string>();
  const usedMirrors = new Set<string>();
  const byAccountAndDay = new Map<string, Transaction[]>();

  for (const transaction of transactions) {
    const key = `${transaction.accountId}|${transaction.date.slice(0, 10)}`;
    const group = byAccountAndDay.get(key);

    if (group) group.push(transaction);
    else byAccountAndDay.set(key, [transaction]);
  }

  for (const transaction of transactions) {
    if (transaction.amount <= 0) continue;
    if (!RESERVE_TEXT.test(normalizeText(transaction.description))) continue;

    const key = `${transaction.accountId}|${transaction.date.slice(0, 10)}`;
    const mirror = (byAccountAndDay.get(key) ?? []).find(
      (other) =>
        !usedMirrors.has(other.id) &&
        other.id !== transaction.id &&
        other.amount < 0 &&
        Math.abs(Math.abs(other.amount) - transaction.amount) <= 1 &&
        internalIds.has(other.id) &&
        RESERVE_TEXT.test(normalizeText(other.description)),
    );

    if (mirror) {
      usedMirrors.add(mirror.id);
      applications.add(transaction.id);
    }
  }

  return applications;
}

/**
 * A transfer from the user's own company into a personal account carries the
 * company CNPJ in the description. It is real personal income (salary,
 * distribution), not a self-transfer that should disappear.
 */
export function isCompanyDistribution(
  transaction: Transaction,
  account: Account | undefined,
  roots: Set<string>,
) {
  if (!account || isCompanyAccount(account)) return false;

  const value = digits(transaction.description);

  for (const root of roots) {
    if (value.includes(root)) return true;
  }

  return false;
}

export function buildCashFlowContext(
  transactions: Transaction[],
  accounts: Account[],
  internalIds: Set<string>,
): CashFlowContext {
  return {
    accountsById: new Map(accounts.map((account) => [account.id, account])),
    internalIds,
    companyRoots: companyRoots(accounts),
    reserveApplicationIds: findReserveApplicationIds(transactions, internalIds),
  };
}

export function classifyTransaction(
  transaction: Transaction,
  context: CashFlowContext,
): CashFlowKind {
  const account = context.accountsById.get(transaction.accountId);

  // Cash basis: card purchases are not cash flows, the invoice payment is.
  if (account?.kind === "credit") return "card";

  // Company accounts are not part of the personal cash flow.
  if (isCompanyAccount(account)) return "companyAccount";

  // Company -> owner distribution. Checked before the generic internal
  // pairing so the PF credit is not hidden as a self-transfer.
  if (isCompanyDistribution(transaction, account, context.companyRoots)) {
    return transaction.amount > 0 ? "companyIncome" : "internalTransfer";
  }

  if (
    context.internalIds.has(transaction.id) ||
    isInternalCardPayment(transaction.description, transaction.category)
  ) {
    return "internalTransfer";
  }

  if (isInvestmentYield(transaction)) return "yield";

  if (context.reserveApplicationIds.has(transaction.id)) {
    return "investmentApplication";
  }

  if (investmentFlowCategory(transaction)) {
    return transaction.amount > 0
      ? "investmentRedemption"
      : "investmentApplication";
  }

  return transaction.amount > 0 ? "income" : "expense";
}

export function classifyCashFlow(
  transactions: Transaction[],
  context: CashFlowContext,
): CashFlowEntry[] {
  return transactions.map((transaction) => ({
    transaction,
    kind: classifyTransaction(transaction, context),
  }));
}

/**
 * Net investment flow turns redemptions into income only when they were not
 * reinvested: applications minus redemptions. A positive net means the period
 * put money into investments (so redemptions were recycled); a negative net
 * means part of the redeemed money left the investment system to be spent.
 */
export function summarizeCashFlow(entries: CashFlowEntry[]): CashFlowSummary {
  let externalIncome = 0;
  let companyIncome = 0;
  let investmentYield = 0;
  let expenses = 0;
  let applications = 0;
  let redemptions = 0;

  for (const { transaction, kind } of entries) {
    const amount = transaction.amount;

    switch (kind) {
      case "income":
        externalIncome += amount;
        break;
      case "companyIncome":
        companyIncome += amount;
        break;
      case "yield":
        if (amount >= 0) investmentYield += amount;
        else expenses += -amount;
        break;
      case "expense":
        expenses += -amount;
        break;
      case "investmentApplication":
        applications += Math.abs(amount);
        break;
      case "investmentRedemption":
        redemptions += Math.abs(amount);
        break;
      default:
        break;
    }
  }

  const netInvested = applications - redemptions;
  const redemptionIncome = netInvested < 0 ? -netInvested : 0;
  const income =
    externalIncome + companyIncome + investmentYield + redemptionIncome;
  const balance = income - expenses;
  // Using the larger side as the base keeps the rate meaningful when the
  // month is funded from savings and income is only a few cents.
  const savingsBase = Math.max(income, expenses);

  return {
    income,
    expenses,
    balance,
    savingsRate:
      income > 0 &&
      expenses > 0 &&
      savingsBase > 0 &&
      income >= expenses * MIN_INCOME_SHARE_OF_EXPENSES
        ? (balance / savingsBase) * 100
        : undefined,
    externalIncome,
    companyIncome,
    investmentYield,
    applications,
    redemptions,
    netInvested,
    redemptionIncome,
  };
}

export function countsAsIncome(kind: CashFlowKind) {
  return kind === "income" || kind === "companyIncome" || kind === "yield";
}

export function countsAsExpense(kind: CashFlowKind) {
  return kind === "expense";
}

/** Rows that move the user's own money and are shown without a sign. */
export function isNeutralCashFlow(kind: CashFlowKind) {
  return !countsAsIncome(kind) && !countsAsExpense(kind);
}

/** Short badge shown next to a transaction row. */
export function cashFlowLabel(kind: CashFlowKind): string | undefined {
  switch (kind) {
    case "companyIncome":
      return "Empresa";
    case "yield":
      return "Rendimento";
    case "investmentApplication":
      return "Aplicação";
    case "investmentRedemption":
      return "Resgate";
    case "internalTransfer":
      return "Transferência";
    case "companyAccount":
      return "PJ";
    case "card":
      return "Cartão";
    default:
      return undefined;
  }
}
