import AsyncStorage from "@react-native-async-storage/async-storage";
import { parseReceiptPayload, type Receipt } from "./receipts";

const STORAGE_KEY = "@fintrack:receipts";
const MAX_RECEIPTS = 200;

/** Keeps the most recent receipt per access key. */
export function upsertReceipt(receipts: Receipt[], receipt: Receipt) {
  return [
    receipt,
    ...receipts.filter((entry) => entry.accessKey !== receipt.accessKey),
  ]
    .sort((a, b) => Date.parse(b.importedAt) - Date.parse(a.importedAt))
    .slice(0, MAX_RECEIPTS);
}

export async function loadReceipts(): Promise<Receipt[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];

    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];

    return parsed
      .map(parseReceiptPayload)
      .filter((receipt): receipt is Receipt => receipt !== null);
  } catch {
    return [];
  }
}

export async function saveReceipts(receipts: Receipt[]): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(receipts));
  } catch {
    // History is a convenience; importing still works in memory.
  }
}

export async function recordReceipt(receipt: Receipt): Promise<Receipt[]> {
  const receipts = upsertReceipt(await loadReceipts(), receipt);
  await saveReceipts(receipts);

  return receipts;
}
