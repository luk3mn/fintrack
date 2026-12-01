import { useCallback, useEffect, useMemo, useState } from "react";
import { useAccounts } from "@/features/accounts/hooks/useAccounts";
import { useTransactions } from "@/features/transactions/hooks/useTransactions";
import {
  spendingBounds,
  spendingCategories,
  summarizeSpending,
  type SpendingGrouping,
  type SpendingPeriod,
} from "@/lib/spending";
import {
  loadSpendingCategoryRules,
  removeSpendingCategoryRule,
  saveSpendingCategoryRules,
  upsertSpendingCategoryRule,
  type SpendingCategoryRule,
} from "@/lib/spendingRules";
import { buildCashFlowContext, classifyTransaction } from "@/lib/cashFlow";
import { findInternalTransferIds, shiftISODate } from "@/lib/transactions";

export function useSpendingScreen() {
  const accountsQuery = useAccounts();
  const [today] = useState(() => new Date());
  const [period, setPeriod] = useState<SpendingPeriod>("month");
  const [month, setMonth] = useState(() => new Date().getMonth());
  const [grouping, setGrouping] = useState<SpendingGrouping>("establishment");
  const [category, setCategory] = useState<string | null>(null);
  const [rules, setRules] = useState<SpendingCategoryRule[]>([]);

  useEffect(() => {
    let active = true;
    loadSpendingCategoryRules().then((saved) => {
      if (active) setRules(saved);
    });
    return () => {
      active = false;
    };
  }, []);

  const bounds = useMemo(
    () => spendingBounds(period, today, month),
    [period, today, month],
  );

  // Match Visão geral: only cash accounts feed the expense flow. Card invoices
  // are already represented by the debit that pays them.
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

  // Only real expenses feed the spending screen. Applications, redemptions,
  // internal transfers, company accounts and card purchases are not personal
  // spending; the card invoice payment already represents the card spending.
  const spendingTransactions = useMemo(
    () =>
      transactionsQuery.transactions.filter(
        (transaction) =>
          classifyTransaction(transaction, cashFlowContext) === "expense",
      ),
    [transactionsQuery.transactions, cashFlowContext],
  );

  const categoryOptions = useMemo(() => {
    const present = spendingCategories(
      spendingTransactions,
      internalIds,
      bounds,
      rules,
    );
    // Keep the current choice visible even if this period has no transactions
    // for it, so the user can still see and clear the filter.
    return category && !present.includes(category)
      ? [...present, category].sort((a, b) => a.localeCompare(b, "pt-BR"))
      : present;
  }, [spendingTransactions, internalIds, bounds, rules, category]);

  const summary = useMemo(
    () =>
      summarizeSpending(
        spendingTransactions,
        internalIds,
        bounds,
        grouping,
        rules,
        category,
      ),
    [spendingTransactions, internalIds, bounds, grouping, rules, category],
  );

  // Chart data ignores the category filter: tapping a slice highlights it and
  // filters the list below, but the donut keeps the whole period composition.
  const allCategories = useMemo(
    () =>
      summarizeSpending(
        spendingTransactions,
        internalIds,
        bounds,
        "category",
        rules,
        null,
      ),
    [spendingTransactions, internalIds, bounds, rules],
  );

  const updateRules = useCallback((next: SpendingCategoryRule[]) => {
    setRules(next);
    void saveSpendingCategoryRules(next);
  }, []);

  const setCategoryForEstablishment = useCallback(
    (name: string, category: string) =>
      updateRules(upsertSpendingCategoryRule(rules, name, category)),
    [rules, updateRules],
  );

  const removeCategoryForEstablishment = useCallback(
    (name: string) => updateRules(removeSpendingCategoryRule(rules, name)),
    [rules, updateRules],
  );

  const refetch = async () => {
    await Promise.all([accountsQuery.refetch(), transactionsQuery.refetch()]);
  };

  return {
    period,
    setPeriod,
    month,
    setMonth,
    grouping,
    setGrouping,
    category,
    setCategory,
    categoryOptions,
    bounds,
    summary,
    categoryTotals: allCategories.rows,
    chartTotal: allCategories.total,
    setCategoryForEstablishment,
    removeCategoryForEstablishment,
    isLoading: accountsQuery.isLoading || transactionsQuery.isLoading,
    isError: accountsQuery.isError || transactionsQuery.isError,
    isRefetching: accountsQuery.isRefetching || transactionsQuery.isRefetching,
    refetch,
  };
}
