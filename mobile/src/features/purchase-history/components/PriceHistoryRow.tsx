import { Text, View } from "react-native";
import { formatUnitPrice } from "@/lib/money";
import type { ItemPriceHistory } from "@/lib/purchaseInsights";
import { useThemeColors } from "@/theme/tokens";

type Props = {
  item: ItemPriceHistory;
};

function formatDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("pt-BR");
}

function formatVariation(value: number) {
  const rounded = Math.abs(value) < 0.05 ? 0 : value;

  return `${rounded > 0 ? "+" : ""}${rounded.toLocaleString("pt-BR", {
    maximumFractionDigits: 1,
  })}%`;
}

export function PriceHistoryRow({ item }: Props) {
  const colors = useThemeColors();
  const change = item.changePct;
  const changeColor =
    change === null
      ? colors.muted
      : change > 0
        ? colors.danger
        : colors.primary;

  return (
    <View
      accessible
      accessibilityLabel={`${item.name}, ${formatUnitPrice(item.unitPriceCents)} por ${
        item.unit
      }, ${item.purchaseCount} ${
        item.purchaseCount === 1 ? "compra" : "compras"
      }, última em ${formatDate(item.lastPurchasedAt)}${
        change !== null ? `, variação de ${formatVariation(change)}` : ""
      }.`}
      className="rounded-2xl px-3 py-3"
      style={{ backgroundColor: colors.card }}
    >
      <View className="flex-row items-start justify-between gap-3">
        <View className="min-w-0 flex-1">
          <Text
            numberOfLines={2}
            className="text-sm font-medium text-foreground"
          >
            {item.name}
          </Text>
          <Text numberOfLines={1} className="pt-0.5 text-[11px] text-muted">
            {item.purchaseCount}{" "}
            {item.purchaseCount === 1 ? "compra" : "compras"} · último em{" "}
            {formatDate(item.lastPurchasedAt)}
          </Text>
        </View>

        <View className="items-end">
          <Text className="text-sm font-semibold text-foreground">
            {formatUnitPrice(item.unitPriceCents)}
            <Text className="text-[11px] font-normal text-muted">
              /{item.unit}
            </Text>
          </Text>
          {change !== null ? (
            <Text
              className="pt-0.5 text-[11px] font-medium"
              style={{ color: changeColor }}
            >
              {formatVariation(change)}
            </Text>
          ) : null}
        </View>
      </View>

      {item.purchaseCount > 1 ? (
        <Text numberOfLines={1} className="pt-1 text-[11px] text-muted">
          Mín {formatUnitPrice(item.minUnitPriceCents)} · máx{" "}
          {formatUnitPrice(item.maxUnitPriceCents)} · média{" "}
          {formatUnitPrice(item.averageUnitPriceCents)}
        </Text>
      ) : null}
    </View>
  );
}
