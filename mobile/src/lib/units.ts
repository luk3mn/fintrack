import type { Cents } from "@/types/domain";
import type { ShoppingUnit } from "./shoppingList";

export type UnitFamily = "mass" | "volume" | "count";

export type UnitInfo = {
  family: UnitFamily;
  /** How many base units (g, ml or item) one of this unit holds. */
  factor: number;
  label: string;
};

const count = (label: string, factor = 1): UnitInfo => ({
  family: "count",
  factor,
  label,
});

const MASS_KG: UnitInfo = { family: "mass", factor: 1_000, label: "kg" };
const MASS_G: UnitInfo = { family: "mass", factor: 1, label: "g" };
const VOLUME_L: UnitInfo = { family: "volume", factor: 1_000, label: "L" };
const VOLUME_ML: UnitInfo = { family: "volume", factor: 1, label: "ml" };

/** Units printed on NFC-e items and how they convert to the list units. */
export const RECEIPT_UNITS: Record<string, UnitInfo> = {
  UN: count("un"),
  UND: count("un"),
  UNI: count("un"),
  UNID: count("un"),
  UNIDADE: count("un"),
  KG: MASS_KG,
  QUILO: MASS_KG,
  QUILOS: MASS_KG,
  G: MASS_G,
  GR: MASS_G,
  GRAMA: MASS_G,
  GRAMAS: MASS_G,
  L: VOLUME_L,
  LT: VOLUME_L,
  LITRO: VOLUME_L,
  LITROS: VOLUME_L,
  ML: VOLUME_ML,
  MILILITRO: VOLUME_ML,
  CX: count("caixa"),
  CAIXA: count("caixa"),
  CAIXAS: count("caixa"),
  PC: count("pacote"),
  PCT: count("pacote"),
  PACOTE: count("pacote"),
  PACOTES: count("pacote"),
  BD: count("bandeja"),
  BANDEJA: count("bandeja"),
  BANDEJAS: count("bandeja"),
  DZ: count("dz", 12),
  DUZIA: count("dz", 12),
  DUZIAS: count("dz", 12),
};

export const SHOPPING_UNIT_INFO: Record<ShoppingUnit, UnitInfo> = {
  un: count("un"),
  pacote: count("pacote"),
  caixa: count("caixa"),
  bandeja: count("bandeja"),
  kg: MASS_KG,
  g: MASS_G,
  L: VOLUME_L,
  ml: VOLUME_ML,
};

export function normalizeReceiptUnit(unit: string) {
  return unit
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "");
}

export function receiptUnitInfo(unit: string): UnitInfo | null {
  return RECEIPT_UNITS[normalizeReceiptUnit(unit)] ?? null;
}

function sameMeasurement(from: UnitInfo, to: UnitInfo) {
  if (from.family !== to.family) return false;
  if (from.family !== "count") return true;
  if (from.label === to.label) return true;

  // Dozens are the only count units that convert into single units. A box,
  // pack or tray is its own package: one box is not one item.
  return (
    (from.label === "dz" && to.label === "un") ||
    (from.label === "un" && to.label === "dz")
  );
}

/**
 * Converts a price per `from` unit into a price per `to` unit.
 *
 * The result may be a fractional number of cents when converting to a much
 * smaller unit (for example R$ 14,90/kg into cents per gram). Keep the
 * fraction while estimating totals and round only the final amount, otherwise
 * a 500 g line would be off by reais.
 */
export function convertPriceCents(
  cents: Cents,
  from: UnitInfo,
  to: UnitInfo,
): Cents | null {
  if (!sameMeasurement(from, to)) return null;

  return (cents * to.factor) / from.factor;
}

/** The list unit that best represents a receipt unit. */
export function shoppingUnitForReceiptUnit(unit: string): ShoppingUnit | null {
  const key = normalizeReceiptUnit(unit);
  const info = RECEIPT_UNITS[key];

  if (!info) return null;

  if (info.family === "mass") {
    return key === "G" || key === "GR" || key === "GRAMA" || key === "GRAMAS"
      ? "g"
      : "kg";
  }

  if (info.family === "volume") {
    return key === "ML" || key === "MILILITRO" ? "ml" : "L";
  }

  if (info.label === "caixa") return "caixa";
  if (info.label === "pacote") return "pacote";
  if (info.label === "bandeja") return "bandeja";

  // Dozens and single units are represented as `un` (the quantity converts).
  return "un";
}

/**
 * Converts a receipt quantity and unit price into another unit of the same
 * family. Returns `null` when the units measure different things.
 */
export function convertReceiptAmount(
  quantity: number,
  unitPriceCents: Cents,
  fromUnit: string,
  to: ShoppingUnit,
): { quantity: number; unitPriceCents: Cents } | null {
  const from = receiptUnitInfo(fromUnit);
  const toInfo = SHOPPING_UNIT_INFO[to];

  if (!from) return null;

  const unitPrice = convertPriceCents(unitPriceCents, from, toInfo);

  if (unitPrice === null) return null;

  const convertedQuantity = (quantity * from.factor) / toInfo.factor;

  return {
    quantity: Math.round(convertedQuantity * 1_000) / 1_000,
    unitPriceCents: unitPrice,
  };
}
