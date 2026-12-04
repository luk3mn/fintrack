import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import { formatBRL } from "@/lib/money";
import type { ShoppingListSummary } from "@/lib/shoppingList";
import { useThemeColors } from "@/theme/tokens";

type Props = {
  summary: ShoppingListSummary | null;
  onPress: () => void;
};

function subtitleFor(summary: ShoppingListSummary | null) {
  if (!summary) return "Monte sua lista e estime o total.";
  if (summary.itemCount === 0) return "Sua lista está vazia.";
  if (summary.totalCents > 0) {
    return `${summary.itemCount} ${
      summary.itemCount === 1 ? "item" : "itens"
    } · ${formatBRL(summary.totalCents)} estimados`;
  }

  return `${summary.itemCount} ${
    summary.itemCount === 1 ? "item" : "itens"
  } · informe os preços`;
}

export function ShoppingListCard({ summary, onPress }: Props) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Abrir lista de mercado"
      accessibilityHint={subtitleFor(summary)}
      onPress={onPress}
      className="flex-row items-center rounded-2xl bg-card px-4 py-4 active:opacity-80"
    >
      <View
        className="mr-3 size-9 items-center justify-center rounded-full"
        style={{ backgroundColor: colors.tile }}
      >
        <Ionicons name="cart-outline" size={18} color={colors.accent} />
      </View>

      <View className="min-w-0 flex-1 pr-3">
        <Text className="text-sm font-medium text-foreground">
          Lista de mercado
        </Text>
        <Text numberOfLines={1} className="pt-0.5 text-xs text-muted">
          {subtitleFor(summary)}
        </Text>
      </View>

      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
    </Pressable>
  );
}
