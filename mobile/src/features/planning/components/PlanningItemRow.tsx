import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import { formatBRL } from "@/lib/money";
import type { PlanItem } from "@/lib/planning";
import { useThemeColors } from "@/theme/tokens";

type Props = {
  item: PlanItem;
  onPress: () => void;
};

export function PlanningItemRow({ item, onPress }: Props) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${formatBRL(
        item.amountCents,
      )} por mês${item.category ? `, categoria ${item.category}` : ""}.`}
      accessibilityHint="Toque para editar ou excluir."
      onPress={onPress}
      className="flex-row items-center rounded-2xl px-4 py-3 active:opacity-80"
      style={{ backgroundColor: colors.card }}
    >
      <View className="min-w-0 flex-1 pr-3">
        <Text numberOfLines={1} className="text-sm font-medium text-foreground">
          {item.name}
        </Text>
        <Text numberOfLines={1} className="pt-0.5 text-[11px] text-muted">
          {item.category ?? "Sem categoria"}
        </Text>
      </View>

      <View className="flex-row items-center gap-2">
        <Text className="text-sm font-semibold text-foreground">
          {formatBRL(item.amountCents)}
        </Text>
        <Ionicons name="chevron-forward" size={14} color={colors.subtle} />
      </View>
    </Pressable>
  );
}
