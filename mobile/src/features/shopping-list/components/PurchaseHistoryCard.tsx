import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import { formatBRL } from "@/lib/money";
import { useThemeColors } from "@/theme/tokens";

type Props = {
  receiptCount: number;
  averageBasketCents: number;
  onPress: () => void;
};

function subtitleFor(receiptCount: number, averageBasketCents: number) {
  if (receiptCount === 0) {
    return "Importe cupons para ver preços e tendências";
  }

  const receipts = `${receiptCount} ${receiptCount === 1 ? "cupom" : "cupons"}`;

  return `${receipts} · média ${formatBRL(averageBasketCents)} por compra`;
}

export function PurchaseHistoryCard({
  receiptCount,
  averageBasketCents,
  onPress,
}: Props) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Abrir histórico de compras"
      accessibilityHint={subtitleFor(receiptCount, averageBasketCents)}
      onPress={onPress}
      className="flex-row items-center rounded-2xl bg-card px-4 py-3.5 active:opacity-80"
    >
      <View
        className="mr-3 size-9 items-center justify-center rounded-full"
        style={{ backgroundColor: colors.tile }}
      >
        <Ionicons name="stats-chart-outline" size={18} color={colors.accent} />
      </View>

      <View className="min-w-0 flex-1 pr-3">
        <Text className="text-sm font-medium text-foreground">
          Histórico de compras
        </Text>
        <Text numberOfLines={2} className="pt-0.5 text-xs text-muted">
          {subtitleFor(receiptCount, averageBasketCents)}
        </Text>
      </View>

      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
    </Pressable>
  );
}
