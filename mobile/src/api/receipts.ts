import {
  parseReceiptPayload,
  ReceiptFetchError,
  type Receipt,
} from "@/lib/receipts";
import { api } from "./client";

/**
 * Imports an NFC-e from its QR URL. The worker fetches and parses the receipt
 * server-side, so the app never opens the state portal. For Pará version 3 QR
 * codes the worker uses NFParse when it is configured.
 */
export async function fetchReceipt(url: string): Promise<Receipt> {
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
