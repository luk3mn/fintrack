import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import { useThemeColors } from "@/theme/tokens";

type Props = {
  onPress: () => void;
};

export function ReceiptImportCard({ onPress }: Props) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Importar cupom fiscal"
      accessibilityHint="Leia o QR code da NFC-e e atualize os preços da lista."
      onPress={onPress}
      className="flex-row items-center rounded-2xl bg-card px-4 py-3.5 active:opacity-80"
    >
      <View
        className="mr-3 size-9 items-center justify-center rounded-full"
        style={{ backgroundColor: colors.tile }}
      >
        <Ionicons name="qr-code-outline" size={18} color={colors.accent} />
      </View>

      <View className="min-w-0 flex-1 pr-3">
        <Text className="text-sm font-medium text-foreground">
          Importar cupom fiscal
        </Text>
        <Text numberOfLines={1} className="pt-0.5 text-xs text-muted">
          Use o QR code da NFC-e para trazer os preços reais
        </Text>
      </View>

      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
    </Pressable>
  );
}
