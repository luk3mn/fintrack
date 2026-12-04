import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { loadReceipts } from "@/lib/purchaseHistory";
import type { Receipt } from "@/lib/receipts";

/** Receipts stored on this device, reloaded whenever the screen is focused. */
export function usePurchaseHistory() {
  const [receipts, setReceipts] = useState<Receipt[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      loadReceipts().then((loaded) => {
        if (!active) return;
        setReceipts(
          [...loaded].sort((a, b) => b.importedAt.localeCompare(a.importedAt)),
        );
      });

      return () => {
        active = false;
      };
    }, []),
  );

  return { receipts: receipts ?? [], isReady: receipts !== null };
}
