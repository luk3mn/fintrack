/**
 * Parses the DANFE HTML returned by the state NFC-e portals into receipt
 * items. The portals share the `tabResult` layout in most states, so the same
 * parser works for the worker response and for receipts fetched on-device.
 *
 * Anything that does not match fails with `unsupported_layout` instead of
 * guessing values.
 */
import type { ReceiptItem } from "./receipts";

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeEntities(value: string) {
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity: string) => {
    if (entity.startsWith("#")) {
      const code =
        entity[1]?.toLowerCase() === "x"
          ? Number.parseInt(entity.slice(2), 16)
          : Number.parseInt(entity.slice(1), 10);

      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }

    return ENTITIES[entity.toLowerCase()] ?? match;
  });
}

/** Strips tags, decodes entities and collapses whitespace. */
function toText(value: string) {
  return decodeEntities(value.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function firstMatch(html: string, patterns: RegExp[]) {
  for (const pattern of patterns) {
    const match = pattern.exec(html);
    if (match?.[1] !== undefined) return match[1];
  }

  return null;
}

/** Parses BRL amounts such as `1.234,56`. */
function parseCents(raw: string | null) {
  if (!raw) return null;

  const cleaned = toText(raw).replace(/[^\d,.-]/g, "");
  const match = cleaned.match(
    /-?\d{1,3}(?:\.\d{3})*,\d{2}|-?\d+,\d{2}|-?\d+\.\d{2}/,
  );

  if (!match) return null;

  const value = Number(
    match[0].includes(",")
      ? match[0].replace(/\./g, "").replace(",", ".")
      : match[0],
  );

  return Number.isFinite(value) ? Math.round(value * 100) : null;
}

/** Parses quantities such as `1`, `0,750` and `1,5`. */
function parseQuantity(raw: string | null) {
  if (!raw) return null;

  const match = toText(raw).match(
    /\d{1,3}(?:\.\d{3})*,\d{1,3}|\d+(?:[.,]\d{1,3})?/,
  );

  if (!match) return null;

  const value = Number(
    match[0].includes(",")
      ? match[0].replace(/\./g, "").replace(",", ".")
      : match[0],
  );

  return Number.isFinite(value) && value > 0 ? value : null;
}

function parseItems(html: string): ReceiptItem[] {
  const table = firstMatch(html, [
    /<table[^>]*id=["']tabResult["'][^>]*>([\s\S]*?)<\/table>/i,
    /id=["']tabResult["'][^>]*>([\s\S]*?)<\/table>/i,
  ]);

  if (!table) return [];

  const rows = table.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) ?? [];
  const items: ReceiptItem[] = [];

  for (const row of rows) {
    const name = toText(
      firstMatch(row, [
        /class=["'][^"']*txtTit[^"']*["'][^>]*>([\s\S]*?)<\/span>/i,
      ]) ?? "",
    );

    if (!name) continue;

    const quantity = parseQuantity(
      firstMatch(row, [
        /class=["'][^"']*Rqtd[^"']*["'][^>]*>([\s\S]*?)<\/span>/i,
      ]),
    );

    const unit = (
      toText(
        firstMatch(row, [
          /class=["'][^"']*RUN[^"']*["'][^>]*>([\s\S]*?)<\/span>/i,
        ]) ?? "",
      ).replace(/^UN\s*:\s*/i, "") || "UN"
    ).slice(0, 12);

    const unitPrice = parseCents(
      firstMatch(row, [
        /class=["'][^"']*RvlUnit[^"']*["'][^>]*>([\s\S]*?)<\/span>/i,
      ]),
    );

    const total = parseCents(
      firstMatch(row, [
        /class=["'][^"']*valor[^"']*["'][^>]*>([\s\S]*?)<\/(?:td|span)>/i,
      ]),
    );

    // Without a quantity or any amount there is nothing trustworthy to show.
    if (quantity === null || (unitPrice === null && total === null)) continue;

    const totalCents = total ?? Math.round(quantity * (unitPrice as number));
    const unitPriceCents =
      unitPrice ?? Math.round(totalCents / Math.max(quantity, 0.001));

    items.push({ name, quantity, unit, unitPriceCents, totalCents });
  }

  return items;
}

function parseTotal(html: string) {
  const label = /Valor\s+total([\s\S]{0,400})/i.exec(html);

  if (label) {
    const cents = parseCents(label[1]);
    if (cents !== null) return cents;
  }

  const block = firstMatch(html, [
    /id=["']totalNota["'][^>]*>([\s\S]*?)<\/div>/i,
  ]);

  return block ? parseCents(block) : null;
}

function parseIssuedAt(html: string) {
  const match =
    /Emiss[ãa]o[^0-9]{0,60}(\d{2})\/(\d{2})\/(\d{4})/i.exec(html) ??
    /(?:Data\s+de\s+Emiss[ãa]o)[^0-9]{0,60}(\d{2})\/(\d{2})\/(\d{4})/i.exec(
      html,
    );

  if (!match) return null;

  const [, day, month, year] = match;

  return `${year}-${month}-${day}`;
}

function parseMerchant(html: string) {
  const raw = firstMatch(html, [
    /id=["']u20["'][^>]*>([\s\S]*?)<\/div>/i,
    /class=["'][^"']*txtTopo[^"']*["'][^>]*>([\s\S]*?)<\/[a-z]+>/i,
    /class=["'][^"']*txtTopo[^"']*["'][^>]*>([\s\S]*?)<\/span>/i,
  ]);

  const merchant = raw ? toText(raw) : "";

  return merchant || null;
}

export type ParsedReceiptHtml = {
  merchant: string | null;
  issuedAt: string | null;
  totalCents: number;
  items: ReceiptItem[];
};

export function parseReceiptHtml(html: string): ParsedReceiptHtml | null {
  const items = parseItems(html);

  if (items.length === 0) return null;

  const itemsTotal = items.reduce((sum, item) => sum + item.totalCents, 0);

  return {
    merchant: parseMerchant(html),
    issuedAt: parseIssuedAt(html),
    totalCents: parseTotal(html) ?? itemsTotal,
    items,
  };
}
