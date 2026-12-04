import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Cents } from "@/types/domain";
import { normalizeText } from "./transactions";

const STORAGE_KEY = "@fintrack:budgets";

/** A recurring monthly limit for one spending category. */
export type Budget = {
  id: string;
  category: string;
  limitCents: Cents;
  createdAt: string;
  updatedAt: string;
};

export type BudgetStatus = "ok" | "warning" | "over" | "empty";
export type BudgetMonthState = "past" | "current" | "future";

export type BudgetProgress = {
  budget: Budget;
  spent: Cents;
  remaining: Cents;
  /** Spent / limit, not clamped so the UI can show the real overshoot. */
  ratio: number;
  status: BudgetStatus;
  /** Linear month-end projection based on the spending so far. */
  projected: Cents;
  projectionRatio: number;
  monthState: BudgetMonthState;
  elapsedDays: number;
  daysInMonth: number;
};

export type BudgetSummary = {
  limit: Cents;
  spent: Cents;
  remaining: Cents;
  ratio: number;
  count: number;
  overCount: number;
  warningCount: number;
};

export function makeBudgetId() {
  return `budget_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

export function budgetStatus(ratio: number, limitCents: Cents): BudgetStatus {
  if (limitCents <= 0) return "empty";
  if (ratio > 1) return "over";
  if (ratio >= 0.8) return "warning";
  return "ok";
}

export function budgetMonthState(
  today: Date,
  monthDate: Date,
): BudgetMonthState {
  const current = new Date(today.getFullYear(), today.getMonth(), 1).getTime();
  const target = new Date(
    monthDate.getFullYear(),
    monthDate.getMonth(),
    1,
  ).getTime();

  if (target < current) return "past";
  if (target > current) return "future";
  return "current";
}

export function budgetMonthDays(today: Date, monthDate: Date) {
  const daysInMonth = new Date(
    monthDate.getFullYear(),
    monthDate.getMonth() + 1,
    0,
  ).getDate();
  const state = budgetMonthState(today, monthDate);
  const elapsedDays =
    state === "current" ? today.getDate() : state === "past" ? daysInMonth : 0;

  return { daysInMonth, elapsedDays, state };
}

/**
 * Combines the saved limits with the real category totals of the period.
 * Categories are normalized because the labels come from different sources
 * (Pluggy, user rules and the budget form).
 */
export function buildBudgetProgress(
  budgets: Budget[],
  spentByCategory: Map<string, Cents>,
  today: Date = new Date(),
  monthDate: Date = today,
): BudgetProgress[] {
  const { daysInMonth, elapsedDays, state } = budgetMonthDays(today, monthDate);

  const rows = budgets.map((budget): BudgetProgress => {
    const spent = spentByCategory.get(normalizeText(budget.category)) ?? 0;
    const limitCents = Math.max(0, budget.limitCents);
    const ratio = limitCents > 0 ? spent / limitCents : 0;
    const projected =
      state === "current" && elapsedDays > 0
        ? Math.round((spent / elapsedDays) * daysInMonth)
        : spent;

    return {
      budget,
      spent,
      remaining: limitCents - spent,
      ratio,
      status: budgetStatus(ratio, limitCents),
      projected,
      projectionRatio: limitCents > 0 ? projected / limitCents : 0,
      monthState: state,
      elapsedDays,
      daysInMonth,
    };
  });

  const rank: Record<BudgetStatus, number> = {
    over: 0,
    warning: 1,
    ok: 2,
    empty: 3,
  };

  return rows.sort(
    (a, b) =>
      rank[a.status] - rank[b.status] ||
      b.ratio - a.ratio ||
      a.budget.category.localeCompare(b.budget.category, "pt-BR"),
  );
}

export function summarizeBudgets(rows: BudgetProgress[]): BudgetSummary {
  const limit = rows.reduce((sum, row) => sum + row.budget.limitCents, 0);
  const spent = rows.reduce((sum, row) => sum + row.spent, 0);

  return {
    limit,
    spent,
    remaining: limit - spent,
    ratio: limit > 0 ? spent / limit : 0,
    count: rows.length,
    overCount: rows.filter((row) => row.status === "over").length,
    warningCount: rows.filter((row) => row.status === "warning").length,
  };
}

function isBudget(value: unknown): value is Budget {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.category === "string" &&
    candidate.category.trim().length > 0 &&
    typeof candidate.limitCents === "number" &&
    Number.isFinite(candidate.limitCents) &&
    candidate.limitCents > 0 &&
    typeof candidate.createdAt === "string" &&
    typeof candidate.updatedAt === "string"
  );
}

/** Budgets are user-owned settings, so they stay on the device for now. */
export async function loadBudgets(): Promise<Budget[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];

    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];

    return parsed.filter(isBudget);
  } catch {
    return [];
  }
}

export async function saveBudgets(budgets: Budget[]): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(budgets));
  } catch {
    // Persistence is a convenience; the screen keeps working in memory.
  }
}
