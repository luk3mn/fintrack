import { useQueries } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { queryKeys } from "@/api/keys";
import { fetchPeriodTransactions } from "@/api/transactions";
import { useAccounts } from "@/features/accounts/hooks/useAccounts";
import {
  INVESTMENT_FLOW_ORDER,
  investmentFlowCategory,
  isReserveFlow,
  type InvestmentFlowCategory,
} from "@/lib/investments";
import {
  findInternalTransferIds,
  isInternalCardPayment,
  shiftISODate,
} from "@/lib/transactions";
import type { Cents } from "@/types/domain";

export type InvestmentFlowPoint = {
  label: string;
  fullLabel: string;
} & Record<InvestmentFlowCategory, Cents>;

const pad = (value: number) => String(value).padStart(2, "0");

const isoDate = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const emptyTotals = (): Record<InvestmentFlowCategory, Cents> => ({
  fixed: 0,
  funds: 0,
  equity: 0,
  other: 0,
});

/**
 * Net applications by investment type. A debit is money that went into the
 * investment and a credit is money that came back, so redemptions subtract
 * from the series instead of being counted as fresh applications. Yield is
 * ignored because it is not part of the applied principal. Values come only
 * from real cash transactions because the investments endpoint has no history.
 * Cofrinho/caixinha reserve moves count as fixed income even though banks post
 * them as internal transfers.
 */
export function useInvestmentFlows() {
  const accountsQuery = useAccounts();
  const [today] = useState(() => new Date());

  const cashAccounts = useMemo(
    () =>
      (accountsQuery.data ?? []).filter((account) => account.kind !== "credit"),
    [accountsQuery.data],
  );

  const months = useMemo(
    () =>
      Array.from(
        { length: today.getMonth() + 1 },
        (_, index) => new Date(today.getFullYear(), index, 1),
      ),
    [today],
  );

  // A small buffer before January lets transfers crossing the year boundary
  // find their pair; the month filter below still ignores anything outside.
  const from = shiftISODate(isoDate(months[0]), -3);
  const to = isoDate(today);

  const transactionQueries = useQueries({
    queries: cashAccounts.map((account) => ({
      queryKey: queryKeys.periodTransactions(account.id, from, to),
      queryFn: () => fetchPeriodTransactions(account.id, from, to),
      staleTime: 5 * 60_000,
    })),
  });

  const transactions = useMemo(
    () => transactionQueries.flatMap((query) => query.data ?? []),
    [transactionQueries],
  );

  const flows = useMemo(() => {
    const internalIds = findInternalTransferIds(transactions);
    const deltas = months.map(emptyTotals);
    // Bank statements often say only "Resgate", without the product. Those
    // redemptions cannot be assigned to a type from the description alone.
    const unclassifiedRedemptions = months.map(() => 0);
    // The query starts a few days before January only to pair transfers; those
    // December days must not be added to the current year's December bucket.
    const yearStart = isoDate(months[0]);

    for (const transaction of transactions) {
      const date = transaction.date.slice(0, 10);
      if (date < yearStart || date > to) continue;

      const monthIndex = Number(date.slice(5, 7)) - 1;
      if (!Number.isInteger(monthIndex) || !deltas[monthIndex]) continue;

      const category = investmentFlowCategory(transaction);
      if (!category) continue;

      // Cofrinho/caixinha moves are internal transfers for cash flow, but they
      // are applications/redemptions for the investment series. Keep them.
      if (
        !isReserveFlow(transaction) &&
        (internalIds.has(transaction.id) ||
          isInternalCardPayment(transaction.description, transaction.category))
      ) {
        continue;
      }

      const amount = Math.abs(transaction.amount);
      if (amount === 0) continue;

      if (transaction.amount > 0 && category === "other") {
        unclassifiedRedemptions[monthIndex] += amount;
        continue;
      }

      // Money leaving the account is an application; money coming back is a
      // redemption, so it reduces what is still applied. Using the absolute
      // value here made every redemption look like a new contribution and the
      // accumulated total grew far beyond the amount actually invested.
      deltas[monthIndex][category] += transaction.amount < 0 ? amount : -amount;
    }

    const running = emptyTotals();
    return months.map((month, index) => {
      for (const key of INVESTMENT_FLOW_ORDER) {
        // Redeeming money applied in a previous year must not push the line
        // below zero: a negative amount has no meaning for "aplicações".
        running[key] = Math.max(0, running[key] + deltas[index][key]);
      }

      // Redemptions without a product name come off the largest balances
      // first, so the total still reflects the money that remains applied.
      let pending = unclassifiedRedemptions[index];
      const byBalance = [...INVESTMENT_FLOW_ORDER].sort(
        (a, b) => running[b] - running[a],
      );
      for (const key of byBalance) {
        if (pending <= 0) break;
        const applied = running[key];
        const taken = Math.min(applied, pending);
        running[key] = applied - taken;
        pending -= taken;
      }

      return {
        label: month
          .toLocaleDateString("pt-BR", { month: "short" })
          .replace(".", ""),
        fullLabel: month.toLocaleDateString("pt-BR", {
          month: "long",
          year: "numeric",
        }),
        ...running,
      };
    });
  }, [months, to, transactions]);

  const keys = useMemo(() => {
    const last = flows[flows.length - 1];
    return last ? INVESTMENT_FLOW_ORDER.filter((key) => last[key] !== 0) : [];
  }, [flows]);

  const isLoading =
    accountsQuery.isLoading ||
    transactionQueries.some((query) => query.isPending);

  const isRefetching =
    accountsQuery.isRefetching ||
    transactionQueries.some((query) => query.isRefetching);

  const refetch = async () => {
    await Promise.all([
      accountsQuery.refetch(),
      ...transactionQueries.map((query) => query.refetch()),
    ]);
  };

  return { flows, keys, isLoading, isRefetching, refetch };
}
