import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Cents } from "@/types/domain";
import { normalizeText } from "./transactions";

const STORAGE_KEY = "@fintrack:planning";

export type PlanMonthState = "past" | "current" | "future";

/** One fixed expense the user expects every month, such as rent or lunch. */
export type PlanItem = {
  id: string;
  name: string;
  /**
   * Spending category used to compare this line with real expenses. Optional
   * because a plan can still be useful as a simple list of fixed costs.
   */
  category: string | null;
  amountCents: Cents;
  createdAt: string;
  updatedAt: string;
};

export type PlanItemInput = {
  name: string;
  category: string | null;
  amountCents: Cents;
};

export function makePlanItemId() {
  return `plan_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

export function planTotal(items: PlanItem[]) {
  return items.reduce((sum, item) => sum + item.amountCents, 0);
}

/**
 * Groups the plan by category so the screen can compare each group with the
 * real spending of the same category. Items without a category are kept under
 * "Sem categoria" but have no real spending to compare.
 */
export function planItemsByCategory(items: PlanItem[]) {
  const groups = new Map<string, { name: string; amount: Cents }>();

  for (const item of items) {
    const name = item.category?.trim() || "Sem categoria";
    const key = normalizeText(name) || "sem-categoria";
    const current = groups.get(key);

    if (current) current.amount += item.amountCents;
    else groups.set(key, { name, amount: item.amountCents });
  }

  return groups;
}

function isPlanItem(value: unknown): value is PlanItem {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.name === "string" &&
    candidate.name.trim().length > 0 &&
    (candidate.category === null || typeof candidate.category === "string") &&
    typeof candidate.amountCents === "number" &&
    Number.isFinite(candidate.amountCents) &&
    candidate.amountCents > 0 &&
    typeof candidate.createdAt === "string" &&
    typeof candidate.updatedAt === "string"
  );
}

/** The plan is user-owned local data, just like budgets and spending rules. */
export async function loadPlanItems(): Promise<PlanItem[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];

    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];

    return parsed.filter(isPlanItem);
  } catch {
    return [];
  }
}

export async function savePlanItems(items: PlanItem[]): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Persistence is a convenience; the screen keeps working in memory.
  }
}
