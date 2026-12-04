import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import { formatBRL, formatUnitPrice } from "@/lib/money";
import type { BasketEstimateLine } from "@/lib/purchaseInsights";
import {
  formatQuantity,
  itemTotalCents,
  type ShoppingItem,
} from "@/lib/shoppingList";
import { useThemeColors } from "@/theme/tokens";

type Props = {
  item: ShoppingItem;
  /** Estimate with a manual or receipt price for this item. */
  estimate?: BasketEstimateLine;
  onToggle: () => void;
  onPress: () => void;
};

export function ShoppingItemRow({ item, estimate, onToggle, onPress }: Props) {
  const colors = useThemeColors();
  const unitPriceCents = estimate?.unitPriceCents ?? item.unitPriceCents;
  const total = estimate?.totalCents ?? itemTotalCents(item);
  const source =
    estimate?.source ?? (item.unitPriceCents !== undefined ? "manual" : "none");
  const unitPrice =
    unitPriceCents !== undefined && unitPriceCents !== null
      ? `${formatUnitPrice(unitPriceCents)}/${item.unit}`
      : undefined;
  const amount = `${formatQuantity(item.quantity)} ${item.unit}`;
  const priceSource = source === "receipt" ? " · histórico" : "";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${amount}${
        total !== undefined && total !== null
          ? `, ${formatBRL(total)}`
          : ", sem preço"
      }${source === "receipt" ? ", preço do histórico" : ""}${
        item.checked ? ", no carrinho" : ""
      }.`}
      accessibilityHint="Toque para editar o item."
      onPress={onPress}
      className={`flex-row items-center rounded-2xl px-3 py-2.5 active:opacity-80 ${
        item.checked ? "opacity-60" : ""
      }`}
      style={{ backgroundColor: colors.card }}
    >
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: item.checked }}
        accessibilityLabel={
          item.checked
            ? `Desmarcar ${item.name} do carrinho`
            : `Marcar ${item.name} como comprado`
        }
        hitSlop={8}
        onPress={onToggle}
        className="mr-3 active:opacity-60"
      >
        <View
          className="size-6 items-center justify-center rounded-full border"
          style={{
            borderColor: item.checked ? colors.primary : colors.border,
            backgroundColor: item.checked ? colors.primary : "transparent",
          }}
        >
          {item.checked ? (
            <Ionicons
              name="checkmark"
              size={14}
              color={colors.primaryForeground}
            />
          ) : null}
        </View>
      </Pressable>

      <View className="min-w-0 flex-1 pr-3">
        <Text
          numberOfLines={1}
          className={`text-sm font-medium ${
            item.checked ? "text-muted line-through" : "text-foreground"
          }`}
        >
          {item.name}
        </Text>
        <Text numberOfLines={1} className="pt-0.5 text-[11px] text-muted">
          {amount}
          {unitPrice ? ` · ${unitPrice}${priceSource}` : " · sem preço"}
        </Text>
      </View>

      <View className="flex-row items-center gap-2">
        <Text
          className="text-xs font-medium"
          style={{
            color:
              total !== undefined && total !== null
                ? colors.foreground
                : colors.subtle,
          }}
        >
          {total !== undefined && total !== null ? formatBRL(total) : "—"}
        </Text>
        <Ionicons name="chevron-forward" size={14} color={colors.subtle} />
      </View>
    </Pressable>
  );
}
