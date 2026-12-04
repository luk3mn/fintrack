import type { Cents } from "@/types/domain";

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const brlCompact = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});

export const toCents = (value: number): Cents => Math.round(value * 100);

export const formatBRL = (cents: Cents) => brl.format(cents / 100);

/**
 * Price of a single unit. Receipts sometimes give a price per kg while the
 * list is in grams, which is a fraction of a cent. Showing the extra decimals
 * keeps the unit price consistent with the line total instead of rounding
 * R$ 0,0149/g to R$ 0,01/g.
 */
export function formatUnitPrice(cents: Cents) {
  if (!Number.isFinite(cents)) return brl.format(0);
  if (Math.abs(cents - Math.round(cents)) < 1e-9) return formatBRL(cents);

  const value = cents / 100;

  return `R$ ${value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  })}`;
}

export const formatBRLCompact = (cents: Cents) => {
  const value = cents / 100;

  // Keep cents for small non-zero amounts. Otherwise a R$ 0,30 yield would be
  // rounded to "R$ 0" and look like nothing happened.
  if (value !== 0 && Math.abs(value) < 100) return brl.format(value);

  return brlCompact.format(value);
};

const shortNumber = new Intl.NumberFormat("pt-BR", {
  maximumFractionDigits: 1,
});

export const formatBRLShort = (cents: Cents) => {
  const value = cents / 100;
  const magnitude = Math.abs(value);

  if (magnitude >= 1_000_000) {
    return `R$ ${shortNumber.format(value / 1_000_000)}mi`;
  }
  if (magnitude >= 10_000) {
    return `R$ ${shortNumber.format(value / 1_000).replace(",0", "")}k`;
  }
  if (magnitude >= 1_000) {
    return `R$ ${shortNumber.format(value / 1_000)}k`;
  }

  return formatBRL(cents);
};

export const formatSignedBRL = (cents: Cents) =>
  cents > 0 ? `+ ${formatBRL(cents)}` : formatBRL(cents);

export const formatNetBRL = (cents: Cents) =>
  cents >= 0 ? `+ ${formatBRL(cents)}` : `- ${formatBRL(Math.abs(cents))}`;

/**
 * Accepts the formats people actually type in Brazil: `1.200,50`, `1200,50`,
 * `1200.50` and `1200`. Returns cents, or `undefined` for empty/invalid input.
 */
export function parseBRLCents(input: string): Cents | undefined {
  const cleaned = input.replace(/[^\d.,]/g, "").trim();
  if (!cleaned) return undefined;

  let normalized: string;
  if (cleaned.includes(",")) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (cleaned.includes(".")) {
    const fraction = cleaned.split(".").pop() ?? "";
    normalized =
      fraction.length === 1 || fraction.length === 2
        ? cleaned
        : cleaned.replace(/\./g, "");
  } else {
    normalized = cleaned;
  }

  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0) return undefined;

  return Math.round(value * 100);
}
