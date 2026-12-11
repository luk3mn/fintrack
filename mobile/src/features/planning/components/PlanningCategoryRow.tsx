import { Text, View } from "react-native";
import { formatBRL } from "@/lib/money";
import { useThemeColors } from "@/theme/tokens";
import type { PlanningCategoryRow as CategoryRow } from "../hooks/usePlanning";

type Props = {
  row: CategoryRow;
};

export function PlanningCategoryRow({ row }: Props) {
  const colors = useThemeColors();
  const color =
    row.ratio > 1
      ? colors.danger
      : row.ratio >= 0.8
        ? colors.warm
        : colors.primary;

  return (
    <View
      accessible
      accessibilityLabel={`${row.name}: ${formatBRL(
        row.spent,
      )} gastos de ${formatBRL(row.planned)} planejados.`}
      className="rounded-2xl px-4 py-3"
      style={{ backgroundColor: colors.card }}
    >
      <View className="flex-row items-center justify-between">
        <Text
          numberOfLines={1}
          className="flex-1 pr-3 text-sm font-medium text-foreground"
        >
          {row.name}
        </Text>
        <View
          className="rounded-full px-2 py-0.5"
          style={{ backgroundColor: `${color}22` }}
        >
          <Text className="text-[10px] font-semibold" style={{ color }}>
            {Math.round(row.ratio * 100)}%
          </Text>
        </View>
      </View>

      <Text className="pt-1 text-xs" style={{ color: colors.muted }}>
        {formatBRL(row.spent)}{" "}
        <Text style={{ color: colors.subtle }}>
          de {formatBRL(row.planned)}
        </Text>
      </Text>

      <View
        className="mt-2 h-1.5 overflow-hidden rounded-full"
        style={{ backgroundColor: colors.border }}
      >
        <View
          className="h-1.5 rounded-full"
          style={{
            width: `${Math.min(Math.max(row.ratio, 0), 1) * 100}%`,
            backgroundColor: color,
          }}
        />
      </View>
    </View>
  );
}
