import { Text, View } from "react-native";
import type { BudgetSummary } from "@/lib/budgets";
import { formatBRL } from "@/lib/money";
import { useThemeColors } from "@/theme/tokens";

type Props = {
  summary: BudgetSummary;
};

export function BudgetSummaryCard({ summary }: Props) {
  const colors = useThemeColors();
  const ratio = summary.ratio;
  const color =
    ratio > 1 ? colors.danger : ratio >= 0.8 ? colors.warm : colors.primary;
  const percent = Math.round(ratio * 100);

  return (
    <View
      accessible
      accessibilityLabel={`Orçamento do mês: ${formatBRL(
        summary.limit,
      )}, ${formatBRL(summary.spent)} gastos, ${percent}% usado.`}
      className="rounded-3xl px-4 py-4"
      style={{ backgroundColor: colors.card }}
    >
      <View className="flex-row items-start justify-between">
        <View className="min-w-0 flex-1 pr-3">
          <Text
            className="text-[11px] font-medium uppercase tracking-wider"
            style={{ color: colors.muted }}
          >
            Orçamento do mês
          </Text>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            className="pt-1 text-2xl font-semibold text-foreground"
          >
            {formatBRL(summary.limit)}
          </Text>
        </View>

        <View
          className="rounded-full px-2.5 py-1"
          style={{ backgroundColor: `${color}22` }}
        >
          <Text className="text-[10px] font-semibold" style={{ color }}>
            {percent}% usado
          </Text>
        </View>
      </View>

      <View
        className="mt-3 h-2 overflow-hidden rounded-full"
        style={{ backgroundColor: colors.border }}
      >
        <View
          className="h-2 rounded-full"
          style={{
            width: `${Math.min(Math.max(ratio, 0), 1) * 100}%`,
            backgroundColor: color,
          }}
        />
      </View>

      <View className="flex-row items-center justify-between pt-2">
        <Text className="text-xs" style={{ color: colors.muted }}>
          {formatBRL(summary.spent)} gastos
        </Text>
        <Text
          className="text-xs font-medium"
          style={{
            color: summary.remaining < 0 ? colors.danger : colors.muted,
          }}
        >
          {summary.remaining < 0
            ? `${formatBRL(Math.abs(summary.remaining))} acima`
            : `${formatBRL(summary.remaining)} disponíveis`}
        </Text>
      </View>

      <Text className="pt-2 text-[11px]" style={{ color: colors.muted }}>
        {summary.count} {summary.count === 1 ? "categoria" : "categorias"}
        {summary.overCount > 0
          ? ` · ${summary.overCount} acima do limite`
          : summary.warningCount > 0
            ? ` · ${summary.warningCount} perto do limite`
            : ""}
      </Text>
    </View>
  );
}
