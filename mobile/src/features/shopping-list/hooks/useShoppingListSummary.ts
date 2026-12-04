import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  loadShoppingList,
  summarizeShoppingList,
  type ShoppingListSummary,
} from "@/lib/shoppingList";

/**
 * Read-only summary for screens that only need the list total. It reloads on
 * focus so the budgets tab reflects edits made in the list screen.
 */
export function useShoppingListSummary() {
  const [summary, setSummary] = useState<ShoppingListSummary | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      loadShoppingList().then((list) => {
        if (!active) return;
        setSummary(summarizeShoppingList(list));
      });

      return () => {
        active = false;
      };
    }, []),
  );

  return summary;
}
