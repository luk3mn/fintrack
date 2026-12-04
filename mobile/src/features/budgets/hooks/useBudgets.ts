import { useCallback, useEffect, useMemo, useState } from "react";
import { useAccounts } from "@/features/accounts/hooks/useAccounts";
import { useTransactions } from "@/features/transactions/hooks/useTransactions";
import {
  buildBudgetProgress,
  loadBudgets,
  makeBudgetId,
  saveBudgets,
  summarizeBudgets,
  type Budget,
} from "@/lib/budgets";
import { buildCashFlowContext, classifyTransaction } from "@/lib/cashFlow";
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

export function useBudgets() {
  const accountsQuery = useAccounts();
  const [today] = useState(() => new Date());
  const [monthOffset, setMonthOffset] = useState(0);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [rules, setRules] = useState<SpendingCategoryRule[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;

    Promise.all([loadBudgets(), loadSpendingCategoryRules()]).then(
      ([savedBudgets, savedRules]) => {
        if (!active) return;
        setBudgets(savedBudgets);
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

  const monthLabel = useMemo(
    () =>
      `${monthDate
        .toLocaleDateString("pt-BR", { month: "long" })
        .toUpperCase()} ${monthDate.getFullYear()}`,
    [monthDate],
  );

  const bounds = useMemo(
    () => spendingBounds("month", monthDate, monthDate.getMonth()),
    [monthDate],
  );

  const accountIds = useMemo(
    () =>
      (accountsQuery.data ?? [])
        .filter((account) => account.kind !== "credit")
        .map((account) => account.id),
    [accountsQuery.data],
  );

  // Buffer before the period so transfers crossing its first day still pair.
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

  const spentByCategory = useMemo(() => {
    const map = new Map<string, Cents>();
    for (const row of categoryTotals.rows) {
      map.set(normalizeText(row.name), row.total);
    }
    return map;
  }, [categoryTotals.rows]);

  const progress = useMemo(
    () => buildBudgetProgress(budgets, spentByCategory, today, monthDate),
    [budgets, spentByCategory, today, monthDate],
  );

  const summary = useMemo(() => summarizeBudgets(progress), [progress]);

  const persist = useCallback((next: Budget[]) => {
    setBudgets(next);
    void saveBudgets(next);
  }, []);

  const createBudget = useCallback(
    (category: string, limitCents: Cents) => {
      const now = new Date().toISOString();
      const next: Budget = {
        id: makeBudgetId(),
        category: category.trim(),
        limitCents,
        createdAt: now,
        updatedAt: now,
      };
      persist([...budgets, next]);
    },
    [budgets, persist],
  );

  const updateBudget = useCallback(
    (id: string, category: string, limitCents: Cents) => {
      const now = new Date().toISOString();
      persist(
        budgets.map((budget) =>
          budget.id === id
            ? {
                ...budget,
                category: category.trim(),
                limitCents,
                updatedAt: now,
              }
            : budget,
        ),
      );
    },
    [budgets, persist],
  );

  const removeBudget = useCallback(
    (id: string) => {
      persist(budgets.filter((budget) => budget.id !== id));
    },
    [budgets, persist],
  );

  const refetch = async () => {
    await Promise.all([accountsQuery.refetch(), transactionsQuery.refetch()]);
  };

  return {
    budgets,
    progress,
    summary,
    monthLabel,
    canGoPrev: monthOffset > -MONTHS_BACK,
    canGoNext: monthOffset < 0,
    goToPreviousMonth: () =>
      setMonthOffset((offset) => Math.max(offset - 1, -MONTHS_BACK)),
    goToNextMonth: () => setMonthOffset((offset) => Math.min(offset + 1, 0)),
    createBudget,
    updateBudget,
    removeBudget,
    isLoading: !ready || accountsQuery.isLoading || transactionsQuery.isLoading,
    isError: accountsQuery.isError || transactionsQuery.isError,
    isRefetching: accountsQuery.isRefetching || transactionsQuery.isRefetching,
    refetch,
  };
}
