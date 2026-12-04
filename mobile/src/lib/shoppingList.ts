import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Cents } from "@/types/domain";
import type { ReceiptItem } from "./receipts";
import { normalizeText } from "./transactions";
import { convertReceiptAmount, shoppingUnitForReceiptUnit } from "./units";

const STORAGE_KEY = "@fintrack:shopping-list";

export const SHOPPING_UNITS = [
  "un",
  "kg",
  "g",
  "L",
  "ml",
  "pacote",
  "caixa",
  "bandeja",
] as const;

export type ShoppingUnit = (typeof SHOPPING_UNITS)[number];

export type ShoppingItem = {
  id: string;
  name: string;
  quantity: number;
  unit: ShoppingUnit;
  /** Price of one `unit`, typed by the user or imported from a receipt. */
  unitPriceCents?: Cents;
  checked: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ShoppingList = {
  items: ShoppingItem[];
  updatedAt: string;
};

export type ShoppingItemInput = {
  name: string;
  quantity: number;
  unit: ShoppingUnit;
  unitPriceCents?: Cents;
};

export type ShoppingListSummary = {
  itemCount: number;
  pricedCount: number;
  missingPriceCount: number;
  checkedCount: number;
  totalCents: Cents;
};

type DefaultItem = { name: string; quantity: number; unit: ShoppingUnit };

/**
 * A standard Brazilian grocery run, seeded once so the list is useful on the
 * very first visit. Prices are never invented: they stay empty until the user
 * types them or a receipt fills them in.
 */
const DEFAULT_ITEMS: DefaultItem[] = [
  { name: "Arroz", quantity: 1, unit: "kg" },
  { name: "Feijão", quantity: 1, unit: "kg" },
  { name: "Leite", quantity: 1, unit: "L" },
  { name: "Café", quantity: 1, unit: "pacote" },
  { name: "Açúcar", quantity: 1, unit: "kg" },
  { name: "Óleo", quantity: 1, unit: "un" },
  { name: "Ovos", quantity: 12, unit: "un" },
  { name: "Pão de forma", quantity: 1, unit: "un" },
  { name: "Frango", quantity: 1, unit: "kg" },
  { name: "Carne", quantity: 1, unit: "kg" },
  { name: "Frutas", quantity: 1, unit: "kg" },
  { name: "Legumes", quantity: 1, unit: "kg" },
  { name: "Detergente", quantity: 1, unit: "un" },
  { name: "Sabão em pó", quantity: 1, unit: "caixa" },
  { name: "Papel higiênico", quantity: 1, unit: "pacote" },
];

/** Common extras that are not part of the seeded list. */
export const QUICK_ADD_ITEMS: { name: string; unit: ShoppingUnit }[] = [
  { name: "Macarrão", unit: "pacote" },
  { name: "Molho de tomate", unit: "un" },
  { name: "Manteiga", unit: "un" },
  { name: "Queijo", unit: "kg" },
  { name: "Presunto", unit: "kg" },
  { name: "Iogurte", unit: "un" },
  { name: "Biscoito", unit: "pacote" },
  { name: "Refrigerante", unit: "L" },
  { name: "Água sanitária", unit: "L" },
  { name: "Amaciante", unit: "L" },
  { name: "Farinha", unit: "kg" },
  { name: "Sal", unit: "kg" },
];

export function makeShoppingItemId() {
  return `item_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

export function createShoppingItem(
  input: ShoppingItemInput,
  now: Date = new Date(),
): ShoppingItem {
  const stamp = now.toISOString();

  return {
    id: makeShoppingItemId(),
    name: input.name.trim(),
    quantity: input.quantity,
    unit: input.unit,
    unitPriceCents: input.unitPriceCents,
    checked: false,
    createdAt: stamp,
    updatedAt: stamp,
  };
}

export function buildDefaultList(now: Date = new Date()): ShoppingList {
  return {
    items: DEFAULT_ITEMS.map((item) =>
      createShoppingItem({ ...item, unitPriceCents: undefined }, now),
    ),
    updatedAt: now.toISOString(),
  };
}

/** Total for the item line, or `undefined` while it has no price. */
export function itemTotalCents(item: ShoppingItem): Cents | undefined {
  if (item.unitPriceCents === undefined) return undefined;
  return Math.round(item.quantity * item.unitPriceCents);
}

export function summarizeShoppingList(
  list: ShoppingList | null | undefined,
): ShoppingListSummary {
  const items = list?.items ?? [];
  let totalCents = 0;
  let pricedCount = 0;
  let checkedCount = 0;

  for (const item of items) {
    if (item.checked) checkedCount += 1;
    const total = itemTotalCents(item);
    if (total !== undefined) {
      totalCents += total;
      pricedCount += 1;
    }
  }

  return {
    itemCount: items.length,
    pricedCount,
    missingPriceCount: items.length - pricedCount,
    checkedCount,
    totalCents,
  };
}

/** Accepts `1`, `1,5` and `0.5`. Returns `undefined` for empty/invalid input. */
export function parseQuantity(input: string): number | undefined {
  const normalized = input
    .replace(",", ".")
    .replace(/[^\d.]/g, "")
    .trim();
  if (!normalized) return undefined;

  const value = Number(normalized);
  if (!Number.isFinite(value) || value <= 0) return undefined;

  return Math.round(value * 1_000) / 1_000;
}

export function formatQuantity(quantity: number) {
  return quantity.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
}

export function quickAddSuggestions(
  list: ShoppingList | null | undefined,
  limit = 8,
) {
  const existing = new Set(
    (list?.items ?? []).map((item) => normalizeText(item.name)),
  );

  return QUICK_ADD_ITEMS.filter(
    (item) => !existing.has(normalizeText(item.name)),
  ).slice(0, limit);
}

function isShoppingUnit(value: unknown): value is ShoppingUnit {
  return (
    typeof value === "string" &&
    (SHOPPING_UNITS as readonly string[]).includes(value)
  );
}

function isShoppingItem(value: unknown): value is ShoppingItem {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.name === "string" &&
    candidate.name.trim().length > 0 &&
    typeof candidate.quantity === "number" &&
    Number.isFinite(candidate.quantity) &&
    candidate.quantity > 0 &&
    isShoppingUnit(candidate.unit) &&
    (candidate.unitPriceCents === undefined ||
      (typeof candidate.unitPriceCents === "number" &&
        Number.isFinite(candidate.unitPriceCents) &&
        candidate.unitPriceCents > 0)) &&
    typeof candidate.checked === "boolean" &&
    typeof candidate.createdAt === "string" &&
    typeof candidate.updatedAt === "string"
  );
}

/**
 * Loads the list from the device. The first run seeds the standard list; an
 * intentionally emptied list is respected instead of being seeded again.
 */
export async function loadShoppingList(): Promise<ShoppingList> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (
        parsed &&
        typeof parsed === "object" &&
        Array.isArray((parsed as { items?: unknown }).items)
      ) {
        const candidate = parsed as { items: unknown[]; updatedAt?: unknown };
        return {
          items: candidate.items.filter(isShoppingItem),
          updatedAt:
            typeof candidate.updatedAt === "string"
              ? candidate.updatedAt
              : new Date().toISOString(),
        };
      }
    }
  } catch {
    // Fall through to the seeded list.
  }

  const seeded = buildDefaultList();
  await saveShoppingList(seeded);
  return seeded;
}

export async function saveShoppingList(list: ShoppingList): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Persistence is a convenience; the screen keeps working in memory.
  }
}

/**
 * Applies receipt prices to the list: matching items get the real unit price,
 * missing items are added with the purchased quantity. The user's planned
 * quantities and checked state are preserved.
 */
export function mergeReceiptItems(
  list: ShoppingList,
  items: ReceiptItem[],
  now: Date = new Date(),
): { list: ShoppingList; added: number; updated: number } {
  const stamp = now.toISOString();
  const next = [...list.items];
  const index = new Map(
    next.map((item, position) => [normalizeText(item.name), position]),
  );
  let added = 0;
  let updated = 0;

  for (const item of items) {
    const key = normalizeText(item.name);
    const position = index.get(key);

    if (position === undefined) {
      const targetUnit = shoppingUnitForReceiptUnit(item.unit) ?? "un";
      const converted = convertReceiptAmount(
        item.quantity,
        item.unitPriceCents,
        item.unit,
        targetUnit,
      );

      index.set(key, next.length);
      next.push(
        createShoppingItem(
          {
            name: item.name,
            quantity: converted?.quantity ?? item.quantity,
            unit: targetUnit,
            unitPriceCents: converted?.unitPriceCents,
          },
          now,
        ),
      );
      added += 1;
    } else {
      // Keep the unit the user planned; only convert the receipt price when
      // both units measure the same thing.
      const converted = convertReceiptAmount(
        item.quantity,
        item.unitPriceCents,
        item.unit,
        next[position].unit,
      );

      if (!converted) continue;

      next[position] = {
        ...next[position],
        unitPriceCents: converted.unitPriceCents,
        updatedAt: stamp,
      };
      updated += 1;
    }
  }

  return { list: { items: next, updatedAt: stamp }, added, updated };
}
