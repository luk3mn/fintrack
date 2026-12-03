import { useQueries } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { queryKeys } from "@/api/keys";
import { fetchPeriodTransactions } from "@/api/transactions";
import { useAccounts } from "@/features/accounts/hooks/useAccounts";
import { useItems } from "@/features/accounts/hooks/useItems";
import { categoryLabel } from "@/lib/categories";
import { withDisplayNames } from "@/lib/connections";
import {
  buildCashFlowContext,
  classifyCashFlow,
  countsAsIncome,
  summarizeCashFlow,
  type CashFlowContext,
  type CashFlowSummary,
} from "@/lib/cashFlow";
import { findInternalTransferIds, shiftISODate } from "@/lib/transactions";
import type { CashFlowPoint } from "@/lib/spending";
import { summarizeAccounts } from "@/lib/summary";
import type { AccountKind, Cents, Transaction } from "@/types/domain";

export type CategoryTotal = {
  name: string;
  amount: Cents;
  share: number;
};

export type OverviewFlows = CashFlowSummary & {
  /** Exactly the positive transactions summed into `income`. */
  incomeTransactions: Transaction[];
};

const ORDER: Record<AccountKind, number> = {
  checking: 0,
  savings: 1,
  credit: 2,
};

const MONTHS_BACK = 36;
const FLOW_BUCKETS = 7;
const SPARKLINE_MONTHS = 6;

const pad = (value: number) => String(value).padStart(2, "0");

const isoDate = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

function boundsFor(base: Date, offset: number) {
  const start = new Date(base.getFullYear(), base.getMonth() + offset, 1);
  const end = new Date(base.getFullYear(), base.getMonth() + offset + 1, 0);

  return {
    startISO: isoDate(start),
    endISO: isoDate(end),
    days: end.getDate(),
    month: start,
  };
}

function totals(
  transactions: Transaction[],
  context: CashFlowContext,
): OverviewFlows {
  const entries = classifyCashFlow(transactions, context);
  const summary = summarizeCashFlow(entries);
  const incomeTransactions = entries
    .filter((entry) => countsAsIncome(entry.kind))
    .map((entry) => entry.transaction);

  return { ...summary, incomeTransactions };
}

function percentChange(current: number, previous: number) {
  if (previous <= 0) return undefined;
  return ((current - previous) / previous) * 100;
}

export function useOverview() {
  const accountsQuery = useAccounts();
  const itemsQuery = useItems();
  const [today] = useState(() => new Date());
  const [monthOffset, setMonthOffset] = useState(0);

  const todayISO = isoDate(today);
  const current = boundsFor(today, monthOffset);
  const previous = boundsFor(today, monthOffset - 1);

  const accounts = useMemo(
    () =>
      [...(accountsQuery.data ?? [])].sort(
        (a, b) => ORDER[a.kind] - ORDER[b.kind] || b.balance - a.balance,
      ),
    [accountsQuery.data],
  );

  const summary = useMemo(() => summarizeAccounts(accounts), [accounts]);

  const connections = useMemo(
    () => withDisplayNames(itemsQuery.data ?? []),
    [itemsQuery.data],
  );

  const cashAccounts = useMemo(
    () => accounts.filter((account) => account.kind !== "credit"),
    [accounts],
  );

  // Fetch enough real months for the KPI sparklines. A small buffer before the
  // window lets transfers crossing its first day find their pair; the month
  // filters below still ignore anything outside their bounds.
  const sparklineStart = boundsFor(today, monthOffset - SPARKLINE_MONTHS + 1);
  const from = shiftISODate(sparklineStart.startISO, -3);
  const to = monthOffset === 0 ? todayISO : current.endISO;

  const periodQueries = useQueries({
    queries: cashAccounts.map((account) => ({
      queryKey: queryKeys.periodTransactions(account.id, from, to),
      queryFn: () => fetchPeriodTransactions(account.id, from, to),
      staleTime: 5 * 60_000,
    })),
  });

  const transactions = useMemo(
    () => periodQueries.flatMap((query) => query.data ?? []),
    [periodQueries],
  );

  const currentEnd = monthOffset === 0 ? todayISO : current.endISO;
  // Compare the current (incomplete) month with the same stretch of the
  // previous month, so the first days of a month do not look like a 100% drop.
  const previousEnd =
    monthOffset === 0
      ? shiftISODate(
          previous.startISO,
          Math.min(today.getDate(), previous.days) - 1,
        )
      : previous.endISO;
  const chartEndDay = monthOffset === 0 ? today.getDate() : current.days;
  const monthShort = current.month
    .toLocaleDateString("pt-BR", { month: "short" })
    .replace(".", "");

  const derived = useMemo(() => {
    const currentTransactions = transactions.filter(
      (transaction) =>
        transaction.date >= current.startISO && transaction.date <= currentEnd,
    );
    const previousTransactions = transactions.filter(
      (transaction) =>
        transaction.date >= previous.startISO &&
        transaction.date <= previousEnd,
    );

    const internalIds = findInternalTransferIds(transactions);
    const context = buildCashFlowContext(transactions, accounts, internalIds);
    const currentTotals = totals(currentTransactions, context);
    const previousTotals = totals(previousTransactions, context);

    const history = Array.from({ length: SPARKLINE_MONTHS }, (_, index) => {
      const offset = monthOffset - SPARKLINE_MONTHS + 1 + index;
      const monthBounds = boundsFor(today, offset);
      const endISO = offset === 0 ? todayISO : monthBounds.endISO;
      const monthTransactions = transactions.filter(
        (transaction) =>
          transaction.date >= monthBounds.startISO &&
          transaction.date <= endISO,
      );
      return totals(monthTransactions, context);
    });
    const sparklines = {
      income: history.map((month) => month.income),
      expenses: history.map((month) => month.expenses),
      savings: history.map((month) => month.savingsRate ?? 0),
    };

    // On the first days of a month there are fewer days than chart slices.
    // Use one slice per elapsed day instead of generating empty buckets with
    // invalid ranges such as "01–00".
    const bucketCount = Math.min(FLOW_BUCKETS, chartEndDay);

    const bucketOf = (date: string) => {
      const day = Number(date.slice(8, 10));
      return Math.min(
        bucketCount - 1,
        Math.max(0, Math.ceil((day * bucketCount) / chartEndDay) - 1),
      );
    };

    const buckets = Array.from({ length: bucketCount }, (_, index) => {
      const fromDay = Math.floor((index * chartEndDay) / bucketCount) + 1;
      const toDay = Math.max(
        fromDay,
        Math.floor(((index + 1) * chartEndDay) / bucketCount),
      );

      return {
        fromDay,
        toDay,
        income: 0,
        expenses: 0,
      };
    });
    const categoryTotals = new Map<string, Cents>();
    const currentEntries = classifyCashFlow(currentTransactions, context);

    for (const { transaction, kind } of currentEntries) {
      const amount = Math.abs(transaction.amount);
      if (amount === 0) continue;

      const bucket = buckets[bucketOf(transaction.date)];
      const isIncome = countsAsIncome(kind) && transaction.amount > 0;
      const isExpense =
        kind === "expense" || (kind === "yield" && transaction.amount < 0);

      if (isIncome) {
        bucket.income += amount;
        continue;
      }
      if (!isExpense) continue;

      bucket.expenses += amount;

      if (kind !== "expense") continue;

      const raw = transaction.category?.trim();
      const name = raw ? categoryLabel(raw) : "Outros";
      categoryTotals.set(name, (categoryTotals.get(name) ?? 0) + amount);
    }

    const categories: CategoryTotal[] = [...categoryTotals.entries()]
      .map(([name, amount]) => ({
        name,
        amount,
        share: currentTotals.expenses > 0 ? amount / currentTotals.expenses : 0,
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 3);

    const flow: CashFlowPoint[] = buckets.map(
      ({ fromDay, toDay, income, expenses }) => {
        const range =
          fromDay === toDay ? pad(fromDay) : `${pad(fromDay)}–${pad(toDay)}`;

        return {
          label: pad(fromDay),
          rangeLabel: `${range} ${monthShort}`,
          income,
          expenses,
        };
      },
    );

    return {
      currentTotals,
      flow,
      // When there are fewer elapsed days than chart slices, each slice is a
      // single day. Label the chart accordingly instead of always saying
      // "semana".
      flowGranularity: bucketCount === chartEndDay ? "dia" : "semana",
      sparklines,
      currentBucket: monthOffset === 0 ? bucketOf(todayISO) : -1,
      categories,
      incomeDelta: percentChange(currentTotals.income, previousTotals.income),
      expensesDelta: percentChange(
        currentTotals.expenses,
        previousTotals.expenses,
      ),
      savingsDelta:
        currentTotals.savingsRate !== undefined &&
        previousTotals.savingsRate !== undefined
          ? currentTotals.savingsRate - previousTotals.savingsRate
          : undefined,
    };
  }, [
    transactions,
    accounts,
    current.startISO,
    currentEnd,
    chartEndDay,
    monthShort,
    previous.startISO,
    previousEnd,
    monthOffset,
    today,
    todayISO,
  ]);

  const lastSync = useMemo(() => {
    const stamps = (itemsQuery.data ?? [])
      .map((item) =>
        item.lastUpdatedAt ? new Date(item.lastUpdatedAt).getTime() : NaN,
      )
      .filter(Number.isFinite);

    return stamps.length ? new Date(Math.max(...stamps)) : undefined;
  }, [itemsQuery.data]);

  const isRefetching =
    accountsQuery.isRefetching ||
    itemsQuery.isRefetching ||
    periodQueries.some((query) => query.isRefetching);

  const refetch = async () => {
    await Promise.all([
      accountsQuery.refetch(),
      itemsQuery.refetch(),
      ...periodQueries.map((query) => query.refetch()),
    ]);
  };

  const monthLabel = `${current.month
    .toLocaleDateString("pt-BR", { month: "long" })
    .toUpperCase()} ${current.month.getFullYear()}`;

  return {
    accounts,
    connections,
    summary,
    monthLabel,
    canGoNext: monthOffset < 0,
    canGoPrev: monthOffset > -MONTHS_BACK,
    isCurrentMonth: monthOffset === 0,
    goToPreviousMonth: () =>
      setMonthOffset((offset) => Math.max(offset - 1, -MONTHS_BACK)),
    goToNextMonth: () => setMonthOffset((offset) => Math.min(offset + 1, 0)),
    income: derived.currentTotals.income,
    incomeTransactions: derived.currentTotals.incomeTransactions,
    expenses: derived.currentTotals.expenses,
    savingsRate: derived.currentTotals.savingsRate,
    applications: derived.currentTotals.applications,
    redemptions: derived.currentTotals.redemptions,
    redemptionIncome: derived.currentTotals.redemptionIncome,
    netInvested: derived.currentTotals.netInvested,
    incomeDelta: derived.incomeDelta,
    expensesDelta: derived.expensesDelta,
    savingsDelta: derived.savingsDelta,
    flow: derived.flow,
    flowGranularity: derived.flowGranularity,
    sparklines: derived.sparklines,
    currentBucket: derived.currentBucket,
    categories: derived.categories,
    lastDay: current.days,
    lastSync,
    isLoading: accountsQuery.isLoading,
    isError: accountsQuery.isError,
    isRefetching,
    isTransactionsLoading: periodQueries.some((query) => query.isPending),
    refetch,
  };
}
