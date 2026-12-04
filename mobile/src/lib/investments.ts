import { maturityDateLabel } from "@/lib/dates";
import { institutionKey, KNOWN_INSTITUTIONS } from "@/lib/institutions";
import { normalizeText } from "@/lib/transactions";
import type { Account, Cents, Investment, Transaction } from "@/types/domain";

export type InvestmentCategory = "fixed" | "funds" | "equity";
export type InvestmentFilter = "all" | InvestmentCategory;
export type InvestmentFlowCategory = InvestmentCategory | "other";

export const CATEGORY_LABELS: Record<InvestmentCategory, string> = {
  fixed: "Renda fixa",
  funds: "Fundos",
  equity: "Ações",
};

export const CATEGORY_ORDER: InvestmentCategory[] = [
  "fixed",
  "funds",
  "equity",
];

export const INVESTMENT_FLOW_LABELS: Record<InvestmentFlowCategory, string> = {
  ...CATEGORY_LABELS,
  other: "Outros",
};

export const INVESTMENT_FLOW_ORDER: InvestmentFlowCategory[] = [
  ...CATEGORY_ORDER,
  "other",
];

/**
 * Match whole words only. Plain `includes("acao")` misclassifies ordinary
 * purchases because words such as "aplicacao", "fundacao" and "alienacao"
 * contain that substring. The same applies to "lca" inside "calcados".
 */
const wholeWords = (words: string[]) =>
  new RegExp(`\\b(?:${words.join("|")})\\b`);

const FIXED_HINTS = [
  "rdb",
  "cdb",
  "lci",
  "lca",
  "tesouro",
  "poupanca",
  "debenture",
  "titulo",
  "titulos",
  "prefixado",
  "posfixado",
  "cdi",
  "ipca",
  "fixed income",
  "renda fixa",
];
const FUND_HINTS = [
  "fundo",
  "fundos",
  "multimercado",
  "mutual fund",
  "mutual funds",
];
const EQUITY_HINTS = [
  "acao",
  "acoes",
  "etf",
  "etfs",
  "stock",
  "stocks",
  "bolsa",
  "b3",
];
const GENERIC_FLOW_HINTS = [
  "aplicacao",
  "aplicacoes",
  "invest",
  "investimento",
  "investimentos",
  "investment",
  "investments",
  "resgate",
  "resgates",
];
// Yield is real, but it is not money applied to the principal.
const YIELD_HINTS = [
  "rendimento",
  "rendimentos",
  "juros",
  "dividendo",
  "dividendos",
  "proceeds",
  "interest",
];

const FIXED = wholeWords(FIXED_HINTS);
const FUNDS = wholeWords(FUND_HINTS);
const EQUITY = wholeWords(EQUITY_HINTS);
const GENERIC_FLOW = wholeWords(GENERIC_FLOW_HINTS);
const YIELD = wholeWords(YIELD_HINTS);

/**
 * Mercado Pago books cofrinho/caixinha movements as internal transfers, so the
 * generic investment hints never see them. The sign tells the direction: a
 * debit reserved money in the reserve and a credit took it back. The positive
 * "Dinheiro reservado" side is the incoming transfer that funds the reserve,
 * not a redemption, so only debits count as reserve contributions.
 */
const RESERVE_DEPOSIT = /\b(?:dinheiro reservado|reserva por gastos)\b/;
const RESERVE_WITHDRAWAL = /\bdinheiro retirado\b/;

type TransactionText = Pick<Transaction, "description" | "category" | "amount">;

const flowText = (transaction: TransactionText) =>
  normalizeText(
    `${transaction.description ?? ""} ${transaction.category ?? ""}`,
  );

/**
 * A movement between the checking account and a cofrinho/caixinha. These are
 * posted as internal transfers, but they are investment applications or
 * redemptions inside a fixed-income reserve.
 */
export function isReserveFlow(
  transaction: Pick<Transaction, "description" | "amount">,
) {
  const text = normalizeText(transaction.description ?? "");
  if (!text) return false;

  return transaction.amount < 0
    ? RESERVE_DEPOSIT.test(text)
    : RESERVE_WITHDRAWAL.test(text);
}

/** Real investment movement type inferred from the bank's own description. */
export function investmentFlowCategory(
  transaction: TransactionText,
): InvestmentFlowCategory | undefined {
  const text = flowText(transaction);
  if (!text || YIELD.test(text)) return undefined;

  if (isReserveFlow(transaction)) return "fixed";

  // Explicit products win over the generic "aplicação"/"invest" wording.
  if (FIXED.test(text)) return "fixed";
  if (FUNDS.test(text)) return "funds";
  if (EQUITY.test(text)) return "equity";
  return GENERIC_FLOW.test(text) ? "other" : undefined;
}

/** Yield is real money, but it is not an application nor a redemption. */
export function isInvestmentYield(transaction: TransactionText) {
  return YIELD.test(flowText(transaction));
}

export function investmentCategory(investment: Investment): InvestmentCategory {
  switch (investment.type) {
    case "MUTUAL_FUND":
      return "funds";
    case "EQUITY":
    case "ETF":
      return "equity";
    default:
      return "fixed";
  }
}

/**
 * Some connectors expose "cofrinhos"/"caixinhas" as reserved balances inside
 * the account (`bankData.reservedBalances`) instead of `/investments`
 * positions. They are fixed-income reserves, so present them as such in the
 * portfolio and in the institution breakdown.
 *
 * Others (Nubank, PicPay) report the same caixinhas as CDBs in `/investments`
 * *and* as reserved balances in the account. To avoid counting them twice, the
 * reserved balance only fills the difference when it exceeds the amount already
 * reported for the connection. That also covers small gaps between the gross
 * balance reserved by the bank and the net balance returned in `/investments`.
 */
export function reservedInvestments(
  accounts: Account[],
  investments: Investment[],
): Investment[] {
  const investedByItem = new Map<string, Cents>();

  for (const investment of investments) {
    investedByItem.set(
      investment.itemId,
      (investedByItem.get(investment.itemId) ?? 0) + investment.balance,
    );
  }

  const accountsByItem = new Map<string, Account[]>();

  for (const account of accounts) {
    if (account.kind === "credit" || account.reservedBalance <= 0) continue;

    const current = accountsByItem.get(account.itemId) ?? [];
    current.push(account);
    accountsByItem.set(account.itemId, current);
  }

  const positions: Investment[] = [];

  for (const [itemId, itemAccounts] of accountsByItem) {
    const invested = investedByItem.get(itemId) ?? 0;

    if (invested === 0) {
      positions.push(
        ...itemAccounts.flatMap((account) =>
          account.reserves
            .filter((reserve) => reserve.balance > 0)
            .map((reserve) => reservePosition(account, reserve)),
        ),
      );
      continue;
    }

    const reserved = itemAccounts.reduce(
      (total, account) => total + account.reservedBalance,
      0,
    );
    const gap = reserved - invested;

    // Ignore rounding noise so we don't add a one-cent position.
    if (gap <= 1) continue;

    const account = itemAccounts[0];
    const matching = itemAccounts
      .flatMap((item) => item.reserves)
      .find((reserve) => Math.abs(reserve.balance - gap) <= 1);

    positions.push({
      id: `reserve-gap:${itemId}`,
      itemId,
      name: matching?.name ?? "Saldo reservado",
      type: "FIXED_INCOME",
      institution: account.institution,
      issuer: account.institution,
      balance: gap,
      currency: account.currency,
    });
  }

  return positions;
}

function reservePosition(
  account: Account,
  reserve: Account["reserves"][number],
): Investment {
  return {
    id: `reserve:${account.id}:${reserve.id}`,
    itemId: account.itemId,
    name: reserve.name,
    type: "FIXED_INCOME",
    institution: account.institution,
    issuer: account.institution,
    balance: reserve.balance,
    currency: reserve.currency,
  };
}

export function shortInvestmentName(name: string) {
  const parts = name
    .split(/\s+-\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length >= 2) {
    const issuer = parts[1].split(/\s+/).slice(0, 2).join(" ");
    return issuer ? `${parts[0]} ${issuer}` : parts[0];
  }

  return name.length > 28 ? `${name.slice(0, 27)}…` : name;
}

export function shortInstitutionName(name: string) {
  const primary = name.split(/\s+-\s+/)[0].trim();
  return primary.split(/\s+/).slice(0, 2).join(" ");
}

export type InvestmentMaturity = {
  id: string;
  date: Date;
  dateLabel: string;
  name: string;
  balance: Cents;
};

export type InvestmentSummary = {
  total: Cents;
  profit: Cents;
  maturities: InvestmentMaturity[];
};

export type InvestmentInstitution = {
  key: string;
  label: string;
  logo: string;
  balance: Cents;
  count: number;
  share: number;
};

export function summarizeInvestmentsByInstitution(
  investments: Investment[],
): InvestmentInstitution[] {
  const totals = new Map<string, { balance: Cents; count: number }>();

  for (const investment of investments) {
    const key =
      institutionKey(
        investment.institution ?? investment.issuer ?? investment.name,
      ) ?? "other";
    const current = totals.get(key) ?? { balance: 0, count: 0 };

    current.balance += investment.balance;
    current.count += 1;
    totals.set(key, current);
  }

  const total = investments.reduce((sum, item) => sum + item.balance, 0);
  const rows: InvestmentInstitution[] = KNOWN_INSTITUTIONS.map(
    ({ key, label, logo }) => {
      const current = totals.get(key) ?? { balance: 0, count: 0 };

      return {
        key,
        label,
        logo,
        balance: current.balance,
        count: current.count,
        share: total > 0 ? current.balance / total : 0,
      };
    },
  );

  const other = totals.get("other");
  if (other) {
    rows.push({
      key: "other",
      label: "Outros",
      logo: "Outros",
      balance: other.balance,
      count: other.count,
      share: total > 0 ? other.balance / total : 0,
    });
  }

  return rows;
}

export function summarizeInvestments(
  investments: Investment[],
): InvestmentSummary {
  const total = investments.reduce((sum, item) => sum + item.balance, 0);
  const profit = investments.reduce((sum, item) => sum + (item.profit ?? 0), 0);

  const maturities = investments
    .filter((investment) => {
      if (!investment.dueDate) return false;
      return !Number.isNaN(new Date(investment.dueDate).getTime());
    })
    .sort(
      (a, b) =>
        new Date(a.dueDate as string).getTime() -
        new Date(b.dueDate as string).getTime(),
    )
    .map((investment) => {
      const date = new Date(investment.dueDate as string);
      return {
        id: investment.id,
        date,
        dateLabel: maturityDateLabel(date),
        name: investment.name,
        balance: investment.balance,
      };
    });

  return { total, profit, maturities };
}
