import type { Cents } from "@/types/domain";
import type { Receipt } from "./receipts";
import type { ShoppingList, ShoppingUnit } from "./shoppingList";
import { normalizeText } from "./transactions";
import {
  convertPriceCents,
  receiptUnitInfo,
  SHOPPING_UNIT_INFO,
  type UnitInfo,
} from "./units";

function isISODate(value: string | null | undefined): value is string {
  return !!value && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

type Observation = {
  key: string;
  name: string;
  unit: UnitInfo;
  unitPriceCents: Cents;
  /** `YYYY-MM-DD` used to compare purchases. */
  date: string;
  importedAt: string;
};

function buildObservations(receipts: Receipt[]): Observation[] {
  const observations: Observation[] = [];

  for (const receipt of receipts) {
    const date = isISODate(receipt.issuedAt)
      ? receipt.issuedAt
      : isISODate(receipt.importedAt.slice(0, 10))
        ? receipt.importedAt.slice(0, 10)
        : null;

    if (!date) continue;

    for (const item of receipt.items) {
      const key = normalizeText(item.name);
      const unit = receiptUnitInfo(item.unit);

      if (!key || !unit || !Number.isFinite(item.unitPriceCents)) continue;
      if (item.unitPriceCents <= 0) continue;

      observations.push({
        key,
        name: item.name.trim(),
        unit,
        unitPriceCents: item.unitPriceCents,
        date,
        importedAt: receipt.importedAt,
      });
    }
  }

  // Oldest first, so the last entry of each group is the latest purchase.
  observations.sort((a, b) => {
    const byDate = a.date.localeCompare(b.date);
    return byDate !== 0 ? byDate : a.importedAt.localeCompare(b.importedAt);
  });

  return observations;
}

function groupObservations(receipts: Receipt[]) {
  const groups = new Map<string, Observation[]>();

  for (const observation of buildObservations(receipts)) {
    const current = groups.get(observation.key);

    if (current) current.push(observation);
    else groups.set(observation.key, [observation]);
  }

  return groups;
}

export type ItemPriceHistory = {
  key: string;
  name: string;
  unit: string;
  unitPriceCents: Cents;
  previousUnitPriceCents: Cents | null;
  /** Percent change against the previous purchase, or `null` with no basis. */
  changePct: number | null;
  minUnitPriceCents: Cents;
  maxUnitPriceCents: Cents;
  averageUnitPriceCents: Cents;
  purchaseCount: number;
  lastPurchasedAt: string;
  lastImportedAt: string;
};

/**
 * Latest price per item, with the previous price and range. Prices from other
 * units are converted only inside the same family (kg/g, L/ml, count).
 */
export function buildPriceHistory(receipts: Receipt[]): ItemPriceHistory[] {
  const history: ItemPriceHistory[] = [];

  for (const observations of groupObservations(receipts).values()) {
    const latest = observations[observations.length - 1];
    const converted = observations
      .map((observation) => ({
        observation,
        price: convertPriceCents(
          observation.unitPriceCents,
          observation.unit,
          latest.unit,
        ),
      }))
      .filter(
        (entry): entry is { observation: Observation; price: Cents } =>
          entry.price !== null,
      );

    if (converted.length === 0) continue;

    const prices = converted.map((entry) => entry.price);
    const latestPrice = prices[prices.length - 1];
    const previousPrice = prices.length > 1 ? prices[prices.length - 2] : null;
    const total = prices.reduce((sum, price) => sum + price, 0);

    history.push({
      key: latest.key,
      name: latest.name,
      unit: latest.unit.label,
      unitPriceCents: latestPrice,
      previousUnitPriceCents: previousPrice,
      changePct:
        previousPrice !== null && previousPrice > 0
          ? ((latestPrice - previousPrice) / previousPrice) * 100
          : null,
      minUnitPriceCents: Math.min(...prices),
      maxUnitPriceCents: Math.max(...prices),
      averageUnitPriceCents: Math.round(total / prices.length),
      purchaseCount: prices.length,
      lastPurchasedAt: latest.date,
      lastImportedAt: latest.importedAt,
    });
  }

  return history.sort(
    (a, b) =>
      b.lastPurchasedAt.localeCompare(a.lastPurchasedAt) ||
      b.lastImportedAt.localeCompare(a.lastImportedAt),
  );
}

export type EstimateSource = "manual" | "receipt" | "none";

export type BasketEstimateLine = {
  itemId: string;
  name: string;
  quantity: number;
  unit: ShoppingUnit;
  unitPriceCents: Cents | null;
  totalCents: Cents | null;
  source: EstimateSource;
  lastPurchasedAt: string | null;
};

export type BasketEstimate = {
  lines: BasketEstimateLine[];
  itemCount: number;
  pricedCount: number;
  manualCount: number;
  /** Items priced with the latest receipt price. */
  receiptCount: number;
  missingCount: number;
  totalCents: Cents;
  /** Most recent purchase used by the estimate. */
  latestPurchaseAt: string | null;
};

/**
 * Prices the shopping list for the next basket. A price typed by the user
 * always wins; otherwise the latest receipt price for the same item is used,
 * converted to the list unit when both units measure the same thing.
 */
export function estimateBasket(
  list: ShoppingList | null | undefined,
  receipts: Receipt[],
): BasketEstimate {
  const groups = groupObservations(receipts);
  const lines: BasketEstimateLine[] = [];
  let totalCents = 0;
  let manualCount = 0;
  let receiptCount = 0;
  let missingCount = 0;
  let latestPurchaseAt: string | null = null;

  for (const item of list?.items ?? []) {
    const target = SHOPPING_UNIT_INFO[item.unit];
    let unitPriceCents: Cents | null = null;
    let source: EstimateSource = "none";
    let lastPurchasedAt: string | null = null;

    if (
      item.unitPriceCents !== undefined &&
      Number.isFinite(item.unitPriceCents) &&
      item.unitPriceCents > 0
    ) {
      unitPriceCents = item.unitPriceCents;
      source = "manual";
      manualCount += 1;
    } else if (target) {
      const observations = groups.get(normalizeText(item.name)) ?? [];

      for (let index = observations.length - 1; index >= 0; index -= 1) {
        const observation = observations[index];
        const converted = convertPriceCents(
          observation.unitPriceCents,
          observation.unit,
          target,
        );

        if (converted !== null) {
          unitPriceCents = converted;
          lastPurchasedAt = observation.date;
          break;
        }
      }

      if (unitPriceCents !== null) {
        source = "receipt";
        receiptCount += 1;
        if (!latestPurchaseAt || (lastPurchasedAt ?? "") > latestPurchaseAt) {
          latestPurchaseAt = lastPurchasedAt;
        }
      }
    }

    const lineTotal =
      unitPriceCents === null
        ? null
        : Math.round(item.quantity * unitPriceCents);

    if (lineTotal === null) missingCount += 1;
    else totalCents += lineTotal;

    lines.push({
      itemId: item.id,
      name: item.name,
      quantity: item.quantity,
      unit: item.unit,
      unitPriceCents,
      totalCents: lineTotal,
      source,
      lastPurchasedAt,
    });
  }

  return {
    lines,
    itemCount: lines.length,
    pricedCount: manualCount + receiptCount,
    manualCount,
    receiptCount,
    missingCount,
    totalCents,
    latestPurchaseAt,
  };
}

export type MonthlyPurchaseSpend = {
  /** `YYYY-MM` */
  key: string;
  label: string;
  fullLabel: string;
  totalCents: Cents;
  receiptCount: number;
  averageCents: Cents;
};

const MONTHS_SHORT = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

const MONTHS_LONG = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

function localMonthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function receiptMonthKey(receipt: Receipt) {
  const date = isISODate(receipt.issuedAt)
    ? receipt.issuedAt
    : receipt.importedAt.slice(0, 10);

  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.slice(0, 7) : null;
}

function shiftMonth(key: string, offset: number) {
  const [year, month] = key.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + offset, 1));

  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(
    2,
    "0",
  )}`;
}

function monthLabels(key: string) {
  const [year, month] = key.split("-").map(Number);
  const index = Math.min(Math.max(month - 1, 0), 11);

  return {
    label: MONTHS_SHORT[index],
    fullLabel: `${MONTHS_LONG[index]} de ${year}`,
  };
}

function spendForMonth(key: string, receipts: Receipt[]): MonthlyPurchaseSpend {
  const totalCents = receipts.reduce(
    (sum, receipt) => sum + receipt.totalCents,
    0,
  );

  return {
    key,
    ...monthLabels(key),
    totalCents,
    receiptCount: receipts.length,
    averageCents:
      receipts.length > 0 ? Math.round(totalCents / receipts.length) : 0,
  };
}

/** Monthly shopping spend for the most recent `months` months. */
export function monthlyPurchaseSpend(
  receipts: Receipt[],
  months = 6,
  today: Date = new Date(),
): MonthlyPurchaseSpend[] {
  const grouped = new Map<string, Receipt[]>();

  for (const receipt of receipts) {
    const key = receiptMonthKey(receipt);
    if (!key) continue;
    const current = grouped.get(key);
    if (current) current.push(receipt);
    else grouped.set(key, [receipt]);
  }

  const currentKey = localMonthKey(today);
  const latestKey = [...grouped.keys()].sort().at(-1) ?? currentKey;
  let anchor = currentKey;
  let buckets = buildMonthBuckets(anchor, months, grouped);

  // When every receipt is older than the window, show the months they are in
  // instead of an empty chart.
  if (
    receipts.length > 0 &&
    buckets.every((bucket) => bucket.receiptCount === 0) &&
    latestKey < currentKey
  ) {
    anchor = latestKey;
    buckets = buildMonthBuckets(anchor, months, grouped);
  }

  return buckets;
}

function buildMonthBuckets(
  anchor: string,
  months: number,
  grouped: Map<string, Receipt[]>,
) {
  const buckets: MonthlyPurchaseSpend[] = [];

  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const key = shiftMonth(anchor, -offset);
    buckets.push(spendForMonth(key, grouped.get(key) ?? []));
  }

  return buckets;
}

export type PurchaseHistorySummary = {
  receiptCount: number;
  totalCents: Cents;
  averageBasketCents: Cents;
  lastPurchasedAt: string | null;
  months: MonthlyPurchaseSpend[];
  current: MonthlyPurchaseSpend | null;
  previous: MonthlyPurchaseSpend | null;
  changePct: number | null;
};

/** Totals and month-over-month change backed only by imported receipts. */
export function summarizePurchaseHistory(
  receipts: Receipt[],
  months = 6,
  today: Date = new Date(),
): PurchaseHistorySummary {
  const receiptCount = receipts.length;
  const totalCents = receipts.reduce(
    (sum, receipt) => sum + receipt.totalCents,
    0,
  );
  const spend = monthlyPurchaseSpend(receipts, months, today);
  const current = spend[spend.length - 1] ?? null;
  const previous = spend[spend.length - 2] ?? null;
  const lastPurchasedAt =
    receipts
      .map((receipt) =>
        isISODate(receipt.issuedAt)
          ? receipt.issuedAt
          : receipt.importedAt.slice(0, 10),
      )
      .filter(isISODate)
      .sort()
      .at(-1) ?? null;

  return {
    receiptCount,
    totalCents,
    averageBasketCents:
      receiptCount > 0 ? Math.round(totalCents / receiptCount) : 0,
    lastPurchasedAt,
    months: spend,
    current,
    previous,
    changePct:
      previous !== null && previous.totalCents > 0 && current !== null
        ? ((current.totalCents - previous.totalCents) / previous.totalCents) *
          100
        : null,
  };
}
