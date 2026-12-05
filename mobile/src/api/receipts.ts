import {
  extractReceiptHtml,
  isParaReceipt,
  paraReceiptRequest,
  parseReceiptPayload,
  receiptFromHtml,
  receiptPortalError,
  ReceiptFetchError,
  type Receipt,
} from "@/lib/receipts";
import { api } from "./client";

const REQUEST_TIMEOUT_MS = 20_000;

async function fetchText(url: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    return await fetch(url, {
      headers: {
        accept: "application/json, text/plain, */*",
        "accept-language": "pt-BR,pt;q=0.9",
        referer: "https://app.sefa.pa.gov.br/consulta-nfce/",
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Pará blocks requests from outside Brazil and renders the receipt through an
 * internal API. Fetching from the device uses the user's own network, which is
 * also why other states keep going through the worker.
 */
async function fetchParaReceipt(url: string): Promise<Receipt> {
  const request = paraReceiptRequest(url);

  if (!request) {
    throw new ReceiptFetchError(
      "invalid_url",
      "O link do QR code não trouxe a chave da nota. Escaneie o QR novamente.",
    );
  }

  let response: Response;

  try {
    response = await fetchText(request.apiUrl);
  } catch {
    throw new ReceiptFetchError(
      "upstream_error",
      "Não consegui falar com a SEFAZ-PA. Verifique sua conexão e tente de novo.",
    );
  }

  const body = await response.text();

  if (!response.ok) {
    const portalError = receiptPortalError(body);
    const challenged =
      /captcha/i.test(portalError ?? "") ||
      /(captcha|cf-chl|challenge-platform|just a moment)/i.test(body);

    if (challenged) {
      throw new ReceiptFetchError(
        "captcha_required",
        portalError ?? "Captcha obrigatório.",
      );
    }

    throw new ReceiptFetchError(
      "portal_error",
      portalError ??
        "A SEFAZ-PA recusou a consulta. Confira o link do QR code.",
    );
  }

  const html = extractReceiptHtml(body);

  if (
    html &&
    !/tabResult/i.test(html) &&
    /(captcha|cf-chl|challenge-platform|just a moment)/i.test(html)
  ) {
    throw new ReceiptFetchError("captcha_required", "Captcha obrigatório.");
  }

  if (!html) {
    throw new ReceiptFetchError(
      "portal_error",
      receiptPortalError(body) ??
        "A SEFAZ-PA não devolveu os dados do cupom. Tente de novo.",
    );
  }

  const receipt = receiptFromHtml(html, url, request.accessKey);

  if (!receipt) {
    throw new ReceiptFetchError(
      "unsupported_layout",
      "Não consegui ler o layout deste cupom. O portal do seu estado ainda não é suportado.",
    );
  }

  return receipt;
}

/** Imports an NFC-e from its QR URL. */
export async function fetchReceipt(url: string): Promise<Receipt> {
  if (isParaReceipt(url)) {
    return fetchParaReceipt(url);
  }

  const payload = await api<unknown>("/receipts", { query: { url } });
  const receipt = parseReceiptPayload(payload);

  if (!receipt) {
    throw new ReceiptFetchError(
      "unsupported_layout",
      "Não consegui ler o layout deste cupom. O portal do seu estado ainda não é suportado.",
    );
  }

  return receipt;
}
