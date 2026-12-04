import { Pressable, Text, View } from "react-native";
import type { BudgetProgress } from "@/lib/budgets";
import { formatBRL } from "@/lib/money";
import { useThemeColors } from "@/theme/tokens";

type Props = {
  progress: BudgetProgress;
  onPress: () => void;
};

function footerText(
  progress: BudgetProgress,
  colors: ReturnType<typeof useThemeColors>,
) {
  if (progress.status === "over") {
    return {
      text: `Excedeu ${formatBRL(Math.abs(progress.remaining))}`,
      color: colors.danger,
    };
  }

  if (progress.monthState === "future") {
    return { text: "Ainda não começou", color: colors.muted };
  }

  if (progress.monthState === "past") {
    return {
      text: `Fechou em ${Math.round(progress.ratio * 100)}% do limite`,
      color: colors.muted,
    };
  }

  if (progress.spent <= 0) {
    return { text: "Nenhum gasto ainda", color: colors.muted };
  }

  // A one- or two-day sample says more about the weekend than about the month.
  if (progress.elapsedDays < 3) {
    return {
      text: `Início do mês · ${Math.round(progress.ratio * 100)}% do limite`,
      color: colors.muted,
    };
  }

  if (progress.projected > progress.budget.limitCents) {
    return {
      text: `Projeção de ${formatBRL(progress.projected)} — acima do limite`,
      color: colors.warm,
    };
  }

  return {
    text: `Projeção de ${formatBRL(progress.projected)} para o mês`,
    color: colors.muted,
  };
}

export function BudgetCard({ progress, onPress }: Props) {
  const colors = useThemeColors();
  const { budget, spent, ratio, status } = progress;
  const color =
    status === "over"
      ? colors.danger
      : status === "warning"
        ? colors.warm
        : colors.primary;
  const footer = footerText(progress, colors);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Orçamento de ${budget.category}: ${formatBRL(
        spent,
      )} de ${formatBRL(budget.limitCents)}.`}
      accessibilityHint="Toque para editar o limite."
      onPress={onPress}
      className="rounded-2xl px-4 py-3 active:opacity-80"
      style={{ backgroundColor: colors.card }}
    >
      <View className="flex-row items-center justify-between">
        <Text
          numberOfLines={1}
          className="flex-1 pr-3 text-sm font-semibold text-foreground"
        >
          {budget.category}
        </Text>
        <View
          className="rounded-full px-2 py-0.5"
          style={{ backgroundColor: `${color}22` }}
        >
          <Text className="text-[10px] font-semibold" style={{ color }}>
            {Math.round(ratio * 100)}%
          </Text>
        </View>
      </View>

      <Text className="pt-1 text-xs" style={{ color: colors.muted }}>
        {formatBRL(spent)}{" "}
        <Text style={{ color: colors.subtle }}>
          de {formatBRL(budget.limitCents)}
        </Text>
      </Text>

      <View
        className="mt-2 h-1.5 overflow-hidden rounded-full"
        style={{ backgroundColor: colors.border }}
      >
        <View
          className="h-1.5 rounded-full"
          style={{
            width: `${Math.min(Math.max(ratio, 0), 1) * 100}%`,
            backgroundColor: color,
          }}
        />
      </View>

      <Text className="pt-1.5 text-[11px]" style={{ color: footer.color }}>
        {footer.text}
      </Text>
    </Pressable>
  );
}
