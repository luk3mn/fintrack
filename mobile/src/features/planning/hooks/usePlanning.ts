import { useCallback, useEffect, useMemo, useState } from "react";
import { useAccounts } from "@/features/accounts/hooks/useAccounts";
import { useTransactions } from "@/features/transactions/hooks/useTransactions";
import { buildCashFlowContext, classifyTransaction } from "@/lib/cashFlow";
import {
  loadPlanItems,
  makePlanItemId,
  planItemsByCategory,
  planTotal,
  savePlanItems,
  type PlanItem,
  type PlanItemInput,
  type PlanMonthState,
} from "@/lib/planning";
import { spendingBounds, summarizeSpending } from "@/lib/spending";
import {
  loadSpendingCategoryRules,
  type SpendingCategoryRule,
} from "@/lib/spendingRules";
import {
  findInternalTransferIds,
  normalizeText,
  shiftISODate,
} from "@/lib/transactions";
import type { Cents } from "@/types/domain";

/** How many months back the picker allows, crossing year boundaries. */
const MONTHS_BACK = 11;
/** Checking next month's plan is useful; further ahead is just a guess. */
const MONTHS_FORWARD = 1;

export type PlanningDayPoint = {
  day: number;
  label: string;
  fullLabel: string;
  /** Cumulative planned amount up to this day, spread evenly over the month. */
  planned: Cents;
  /** Cumulative real spending, or null after the last day with data. */
  actual: Cents | null;
};

export type PlanningCategoryRow = {
  key: string;
  name: string;
  planned: Cents;
  spent: Cents;
  ratio: number;
};

/**
 * Recurring fixed-expense plan plus the real cash expenses of a chosen month.
 *
 * The plan repeats every month (like category budgets), so the month picker
 * only changes which month is compared. Real spending reuses the same
 * classification as the rest of the app, so transfers, investments and
 * card-invoice mirrors never inflate the comparison.
 */
export function usePlanning() {
  const accountsQuery = useAccounts();
  const [today] = useState(() => new Date());
  const [monthOffset, setMonthOffset] = useState(0);
  const [items, setItems] = useState<PlanItem[]>([]);
  const [rules, setRules] = useState<SpendingCategoryRule[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;

    Promise.all([loadPlanItems(), loadSpendingCategoryRules()]).then(
      ([savedItems, savedRules]) => {
        if (!active) return;
        setItems(savedItems);
        setRules(savedRules);
        setReady(true);
      },
    );

    return () => {
      active = false;
    };
  }, []);

  const monthDate = useMemo(
    () => new Date(today.getFullYear(), today.getMonth() + monthOffset, 1),
    [today, monthOffset],
  );

  const monthName = useMemo(
    () => monthDate.toLocaleDateString("pt-BR", { month: "long" }),
    [monthDate],
  );
  const monthLabel = useMemo(
    () => `${monthName.toUpperCase()} ${monthDate.getFullYear()}`,
    [monthName, monthDate],
  );

  const monthState: PlanMonthState =
    monthOffset > 0 ? "future" : monthOffset < 0 ? "past" : "current";
  const daysInMonth = useMemo(
    () =>
      new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0).getDate(),
    [monthDate],
  );
  const elapsedDays =
    monthState === "current"
      ? today.getDate()
      : monthState === "past"
        ? daysInMonth
        : 0;
  const lastActualDay = elapsedDays;

  const plannedTotal = useMemo(() => planTotal(items), [items]);

  const bounds = useMemo(
    () => spendingBounds("month", monthDate, monthDate.getMonth()),
    [monthDate],
  );

  // Match the rest of the app: only cash accounts feed the expense flow.
  const accountIds = useMemo(
    () =>
      (accountsQuery.data ?? [])
        .filter((account) => account.kind !== "credit")
        .map((account) => account.id),
    [accountsQuery.data],
  );

  // Buffer before the month so transfers crossing its first day still pair.
  const fetchFrom = useMemo(() => shiftISODate(bounds.from, -3), [bounds.from]);
  const transactionsQuery = useTransactions({
    accountIds,
    from: fetchFrom,
    to: bounds.to,
  });

  const internalIds = useMemo(
    () => findInternalTransferIds(transactionsQuery.transactions),
    [transactionsQuery.transactions],
  );

  const accounts = useMemo(
    () => accountsQuery.data ?? [],
    [accountsQuery.data],
  );

  const cashFlowContext = useMemo(
    () =>
      buildCashFlowContext(
        transactionsQuery.transactions,
        accounts,
        internalIds,
      ),
    [transactionsQuery.transactions, accounts, internalIds],
  );

  const spendingTransactions = useMemo(
    () =>
      transactionsQuery.transactions.filter(
        (transaction) =>
          classifyTransaction(transaction, cashFlowContext) === "expense",
      ),
    [transactionsQuery.transactions, cashFlowContext],
  );

  const categoryTotals = useMemo(
    () =>
      summarizeSpending(
        spendingTransactions,
        internalIds,
        bounds,
        "category",
        rules,
      ),
    [spendingTransactions, internalIds, bounds, rules],
  );

  // Sum the same expense transactions per day; the chart needs a cumulative
  // series, not just the month total.
  const dailySpending = useMemo(() => {
    const totals = new Map<number, Cents>();

    for (const transaction of spendingTransactions) {
      if (transaction.amount >= 0) continue;

      const date = transaction.date.slice(0, 10);
      if (date < bounds.from || date > bounds.to) continue;

      const day = Number(date.slice(8, 10));
      if (!Number.isInteger(day) || day < 1 || day > daysInMonth) continue;

      totals.set(day, (totals.get(day) ?? 0) + Math.abs(transaction.amount));
    }

    return totals;
  }, [spendingTransactions, bounds, daysInMonth]);

  const actualTotal = useMemo(() => {
    if (monthState === "future") return 0;

    let total = 0;
    for (const [day, amount] of dailySpending) {
      if (day <= lastActualDay) total += amount;
    }
    return total;
  }, [dailySpending, lastActualDay, monthState]);

  const plannedToDate = useMemo(() => {
    if (monthState === "future") return 0;
    return Math.round((plannedTotal * elapsedDays) / daysInMonth);
  }, [monthState, plannedTotal, elapsedDays, daysInMonth]);

  const dayRows = useMemo(() => {
    const rows: PlanningDayPoint[] = [];
    let cumulative = 0;

    for (let day = 1; day <= daysInMonth; day += 1) {
      cumulative += dailySpending.get(day) ?? 0;

      rows.push({
        day,
        label: String(day),
        fullLabel: `${day} de ${monthName}`,
        planned: Math.round((plannedTotal * day) / daysInMonth),
        actual:
          monthState === "future" || day > lastActualDay ? null : cumulative,
      });
    }

    return rows;
  }, [
    dailySpending,
    daysInMonth,
    plannedTotal,
    monthState,
    lastActualDay,
    monthName,
  ]);

  const spentByCategory = useMemo(() => {
    const map = new Map<string, Cents>();
    for (const row of categoryTotals.rows) {
      map.set(normalizeText(row.name), row.total);
    }
    return map;
  }, [categoryTotals.rows]);

  const categoryRows = useMemo(() => {
    const planned = planItemsByCategory(items);

    return [...planned.entries()]
      .filter(([, group]) => group.name !== "Sem categoria")
      .map(([key, group]): PlanningCategoryRow => {
        const spent = spentByCategory.get(key) ?? 0;

        return {
          key,
          name: group.name,
          planned: group.amount,
          spent,
          ratio: group.amount > 0 ? spent / group.amount : 0,
        };
      })
      .sort((a, b) => b.planned - a.planned);
  }, [items, spentByCategory]);

  const plannedCategoryKeys = useMemo(
    () => new Set(categoryRows.map((row) => row.key)),
    [categoryRows],
  );

  const unplannedSpent = useMemo(
    () =>
      categoryTotals.rows
        .filter((row) => !plannedCategoryKeys.has(normalizeText(row.name)))
        .reduce((sum, row) => sum + row.total, 0),
    [categoryTotals.rows, plannedCategoryKeys],
  );

  const ratio = plannedTotal > 0 ? actualTotal / plannedTotal : 0;
  const paceRatio = plannedToDate > 0 ? actualTotal / plannedToDate : 0;
  const remaining = plannedTotal - actualTotal;
  const projected =
    monthState === "current" && elapsedDays > 0
      ? Math.round((actualTotal / elapsedDays) * daysInMonth)
      : monthState === "past"
        ? actualTotal
        : 0;

  const persist = useCallback((next: PlanItem[]) => {
    setItems(next);
    void savePlanItems(next);
  }, []);

  const createItem = useCallback(
    (input: PlanItemInput) => {
      const now = new Date().toISOString();
      persist([
        ...items,
        {
          id: makePlanItemId(),
          name: input.name.trim(),
          category: input.category?.trim() || null,
          amountCents: input.amountCents,
          createdAt: now,
          updatedAt: now,
        },
      ]);
    },
    [items, persist],
  );

  const updateItem = useCallback(
    (id: string, input: PlanItemInput) => {
      const now = new Date().toISOString();
      persist(
        items.map((item) =>
          item.id === id
            ? {
                ...item,
                name: input.name.trim(),
                category: input.category?.trim() || null,
                amountCents: input.amountCents,
                updatedAt: now,
              }
            : item,
        ),
      );
    },
    [items, persist],
  );

  const removeItem = useCallback(
    (id: string) => {
      persist(items.filter((item) => item.id !== id));
    },
    [items, persist],
  );

  const refetch = async () => {
    await Promise.all([accountsQuery.refetch(), transactionsQuery.refetch()]);
  };

  return {
    items,
    itemCount: items.length,
    plannedTotal,
    actualTotal,
    plannedToDate,
    remaining,
    ratio,
    paceRatio,
    projected,
    monthState,
    elapsedDays,
    daysInMonth,
    monthName,
    monthLabel,
    dayRows,
    categoryRows,
    unplannedSpent,
    canGoPrev: monthOffset > -MONTHS_BACK,
    canGoNext: monthOffset < MONTHS_FORWARD,
    goToPreviousMonth: () =>
      setMonthOffset((offset) => Math.max(offset - 1, -MONTHS_BACK)),
    goToNextMonth: () =>
      setMonthOffset((offset) => Math.min(offset + 1, MONTHS_FORWARD)),
    createItem,
    updateItem,
    removeItem,
    isLoading: !ready || accountsQuery.isLoading || transactionsQuery.isLoading,
    isError: accountsQuery.isError || transactionsQuery.isError,
    isRefetching: accountsQuery.isRefetching || transactionsQuery.isRefetching,
    refetch,
  };
}
