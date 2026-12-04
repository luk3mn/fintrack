import { useMemo, useState } from "react";
import { useAccounts } from "@/features/accounts/hooks/useAccounts";
import { useItems } from "@/features/accounts/hooks/useItems";
import {
  investmentCategory,
  reservedInvestments,
  summarizeInvestments,
  type InvestmentFilter,
} from "@/lib/investments";
import { useInvestmentFlows } from "./useInvestmentFlows";
import { useInvestments } from "./useInvestments";

const updatedAt = (value?: string) => {
  if (!value) return 0;
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
};

export function useInvestmentsScreen() {
  const investmentsQuery = useInvestments();
  const accountsQuery = useAccounts();
  const investmentFlows = useInvestmentFlows();
  const itemsQuery = useItems();
  const [filter, setFilter] = useState<InvestmentFilter>("all");

  const investments = useMemo(() => {
    const reported = investmentsQuery.data ?? [];
    const reserved = reservedInvestments(accountsQuery.data ?? [], reported);

    return [...reported, ...reserved]
      .filter((investment) => investment.balance > 0)
      .sort((a, b) => b.balance - a.balance);
  }, [accountsQuery.data, investmentsQuery.data]);

  const summary = useMemo(
    () => summarizeInvestments(investments),
    [investments],
  );

  const visibleInvestments = useMemo(
    () =>
      filter === "all"
        ? investments
        : investments.filter(
            (investment) => investmentCategory(investment) === filter,
          ),
    [investments, filter],
  );

  const lastSync = useMemo(() => {
    const stamps = (itemsQuery.data ?? [])
      .map((item) => updatedAt(item.lastUpdatedAt))
      .filter((stamp) => stamp > 0);

    return stamps.length ? new Date(Math.max(...stamps)) : undefined;
  }, [itemsQuery.data]);

  const isRefetching =
    investmentsQuery.isRefetching ||
    accountsQuery.isRefetching ||
    itemsQuery.isRefetching ||
    investmentFlows.isRefetching;

  const refetch = async () => {
    await Promise.all([
      investmentsQuery.refetch(),
      accountsQuery.refetch(),
      itemsQuery.refetch(),
      investmentFlows.refetch(),
    ]);
  };

  return {
    investments,
    visibleInvestments,
    summary,
    investmentFlows,
    filter,
    setFilter,
    lastSync,
    isLoading: investmentsQuery.isLoading || accountsQuery.isLoading,
    isError: investmentsQuery.isError,
    isSyncLoading: itemsQuery.isLoading,
    isRefetching,
    refetch,
  };
}
