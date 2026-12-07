import type { Cents } from "@/types/domain";

export type ReceiptItem = {
  name: string;
  quantity: number;
  unit: string;
  unitPriceCents: Cents;
  totalCents: Cents;
};

export type Receipt = {
  accessKey: string;
  merchant: string | null;
  /** `YYYY-MM-DD`, when the portal exposes the emission date. */
  issuedAt: string | null;
  totalCents: Cents;
  items: ReceiptItem[];
  sourceUrl: string;
  importedAt: string;
};

const ACCESS_KEY = /^\d{44}$/;

export type ReceiptErrorCode =
  | "invalid_url"
  | "unsupported_layout"
  | "upstream_error"
  | "portal_error"
  | "captcha_required";

/** A failure with a message that can be shown to the user as-is. */
export class ReceiptFetchError extends Error {
  constructor(
    readonly code: ReceiptErrorCode,
    message: string,
  ) {
    super(message);
  }
}

/** Query params from both the URL and the hash route (`#/qrcode?...`). */
export function receiptParams(url: URL) {
  const params = new URLSearchParams(url.search);
  const queryStart = url.hash.indexOf("?");

  if (queryStart >= 0) {
    const hashParams = new URLSearchParams(url.hash.slice(queryStart + 1));

    hashParams.forEach((value, key) => {
      if (!params.has(key)) params.set(key, value);
    });
  }

  return params;
}

export function isReceiptUrl(value: string) {
  try {
    const url = new URL(value.trim());

    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      /(^|\.)gov\.br$/i.test(url.hostname)
    );
  } catch {
    return false;
  }
}

/** Reads the 44-digit key from the QR URL (`chNFe` or `p` parameter). */
export function extractAccessKey(value: string) {
  const trimmed = value.trim();
  const compact = trimmed.replace(/[\s.-]/g, "");

  if (ACCESS_KEY.test(compact)) return compact;

  try {
    const params = receiptParams(new URL(trimmed));
    const fromChNFe = params.get("chNFe")?.trim();
    const fromP = params.get("p")?.split("|")[0]?.trim();

    for (const candidate of [fromChNFe, fromP]) {
      if (candidate && ACCESS_KEY.test(candidate)) return candidate;
    }

    const anywhere = compact.match(/\d{44}/);

    if (anywhere) return anywhere[0];
  } catch {
    // Not a URL; nothing else to extract.
  }

  return null;
}

/**
 * Accepts the QR URL or the printed 44-digit key. Keys from Pará can be
 * looked up with the current QR layout (version 3), which only carries the
 * key, version and environment for online receipts.
 */
export function normalizeReceiptInput(value: string) {
  const trimmed = value.trim();

  if (isReceiptUrl(trimmed)) return trimmed;

  const key = extractAccessKey(trimmed);

  if (key?.startsWith("15")) {
    return `https://app.sefa.pa.gov.br/consulta-nfce/#/qrcode?chNFe=${key}&nVersao=3&tpAmb=1`;
  }

  return null;
}

function isCents(value: unknown): value is Cents {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function parseItem(value: unknown): ReceiptItem | null {
  if (!value || typeof value !== "object") return null;

  const item = value as Record<string, unknown>;

  if (
    typeof item.name !== "string" ||
    !item.name.trim() ||
    typeof item.quantity !== "number" ||
    !Number.isFinite(item.quantity) ||
    item.quantity <= 0 ||
    typeof item.unit !== "string" ||
    !isCents(item.unitPriceCents) ||
    !isCents(item.totalCents)
  ) {
    return null;
  }

  return {
    name: item.name.trim(),
    quantity: item.quantity,
    unit: item.unit,
    unitPriceCents: item.unitPriceCents,
    totalCents: item.totalCents,
  };
}

/** Validates the worker response so screens never render invented data. */
export function parseReceiptPayload(value: unknown): Receipt | null {
  if (!value || typeof value !== "object") return null;

  const payload = value as Record<string, unknown>;

  if (
    typeof payload.accessKey !== "string" ||
    !ACCESS_KEY.test(payload.accessKey) ||
    !isCents(payload.totalCents) ||
    typeof payload.sourceUrl !== "string" ||
    !Array.isArray(payload.items)
  ) {
    return null;
  }

  const items = payload.items
    .map(parseItem)
    .filter((item): item is ReceiptItem => item !== null);

  if (items.length === 0) return null;

  return {
    accessKey: payload.accessKey,
    merchant:
      typeof payload.merchant === "string" && payload.merchant.trim()
        ? payload.merchant.trim()
        : null,
    issuedAt:
      typeof payload.issuedAt === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(payload.issuedAt)
        ? payload.issuedAt
        : null,
    totalCents: payload.totalCents,
    items,
    sourceUrl: payload.sourceUrl,
    importedAt:
      typeof payload.importedAt === "string" &&
      !Number.isNaN(Date.parse(payload.importedAt))
        ? payload.importedAt
        : new Date().toISOString(),
  };
}
