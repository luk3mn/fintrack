import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { loadReceipts } from "@/lib/purchaseHistory";
import { estimateBasket, type BasketEstimate } from "@/lib/purchaseInsights";
import {
  loadShoppingList,
  summarizeShoppingList,
  type ShoppingListSummary,
} from "@/lib/shoppingList";

export type ShoppingListSnapshot = {
  summary: ShoppingListSummary;
  estimate: BasketEstimate;
};

/**
 * Read-only snapshot for screens that only need the list total. It reloads on
 * focus so the budgets tab reflects edits made in the list screen, including
 * prices from imported receipts.
 */
export function useShoppingListSummary() {
  const [snapshot, setSnapshot] = useState<ShoppingListSnapshot | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      Promise.all([loadShoppingList(), loadReceipts()]).then(
        ([list, receipts]) => {
          if (!active) return;

          setSnapshot({
            summary: summarizeShoppingList(list),
            estimate: estimateBasket(list, receipts),
          });
        },
      );

      return () => {
        active = false;
      };
    }, []),
  );

  return snapshot;
}
