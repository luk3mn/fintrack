import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { loadReceipts } from "@/lib/purchaseHistory";
import type { Receipt } from "@/lib/receipts";
import { estimateBasket } from "@/lib/purchaseInsights";
import {
  buildDefaultList,
  createShoppingItem,
  loadShoppingList,
  quickAddSuggestions,
  saveShoppingList,
  summarizeShoppingList,
  type ShoppingItem,
  type ShoppingItemInput,
  type ShoppingList,
  type ShoppingUnit,
} from "@/lib/shoppingList";

function withItems(list: ShoppingList, items: ShoppingItem[]): ShoppingList {
  return { items, updatedAt: new Date().toISOString() };
}

export function useShoppingList() {
  const [list, setList] = useState<ShoppingList | null>(null);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [ready, setReady] = useState(false);

  // Reload on focus so prices imported from a receipt (or edits made on
  // another screen) show up when the user comes back to the list.
  useFocusEffect(
    useCallback(() => {
      let active = true;

      Promise.all([loadShoppingList(), loadReceipts()]).then(
        ([loaded, storedReceipts]) => {
          if (!active) return;
          setList(loaded);
          setReceipts(storedReceipts);
          setReady(true);
        },
      );

      return () => {
        active = false;
      };
    }, []),
  );

  // Persist every change after the first load. Saving the freshly loaded list
  // once is harmless and keeps this effect free of stale closures.
  useEffect(() => {
    if (!list) return;
    void saveShoppingList(list);
  }, [list]);

  const addItem = useCallback((input: ShoppingItemInput) => {
    setList((current) => {
      if (!current) return current;
      return withItems(current, [...current.items, createShoppingItem(input)]);
    });
  }, []);

  const updateItem = useCallback((id: string, input: ShoppingItemInput) => {
    setList((current) => {
      if (!current) return current;

      return withItems(
        current,
        current.items.map((item) =>
          item.id === id
            ? {
                ...item,
                name: input.name.trim(),
                quantity: input.quantity,
                unit: input.unit,
                unitPriceCents: input.unitPriceCents,
                updatedAt: new Date().toISOString(),
              }
            : item,
        ),
      );
    });
  }, []);

  const quickAdd = useCallback((name: string, unit: ShoppingUnit) => {
    setList((current) => {
      if (!current) return current;
      return withItems(current, [
        ...current.items,
        createShoppingItem({ name, quantity: 1, unit }),
      ]);
    });
  }, []);

  const removeItem = useCallback((id: string) => {
    setList((current) => {
      if (!current) return current;
      return withItems(
        current,
        current.items.filter((item) => item.id !== id),
      );
    });
  }, []);

  const toggleItem = useCallback((id: string) => {
    setList((current) => {
      if (!current) return current;
      return withItems(
        current,
        current.items.map((item) =>
          item.id === id
            ? {
                ...item,
                checked: !item.checked,
                updatedAt: new Date().toISOString(),
              }
            : item,
        ),
      );
    });
  }, []);

  const clearChecked = useCallback(() => {
    setList((current) => {
      if (!current) return current;
      return withItems(
        current,
        current.items.filter((item) => !item.checked),
      );
    });
  }, []);

  const clearAll = useCallback(() => {
    setList((current) => (current ? withItems(current, []) : current));
  }, []);

  const resetToDefault = useCallback(() => {
    setList(buildDefaultList());
  }, []);

  const summary = useMemo(() => summarizeShoppingList(list), [list]);
  const estimate = useMemo(
    () => estimateBasket(list, receipts),
    [list, receipts],
  );
  const suggestions = useMemo(() => quickAddSuggestions(list), [list]);

  return {
    list,
    items: list?.items ?? [],
    summary,
    estimate,
    receipts,
    suggestions,
    isReady: ready,
    addItem,
    updateItem,
    quickAdd,
    removeItem,
    toggleItem,
    clearChecked,
    clearAll,
    resetToDefault,
  };
}
