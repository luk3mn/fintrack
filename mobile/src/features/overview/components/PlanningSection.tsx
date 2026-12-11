import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useThemeColors } from "@/theme/tokens";

export function PlanningSection() {
  const router = useRouter();
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Abrir planejamento mensal"
      onPress={() => router.navigate("/planning")}
      className="flex-row items-center rounded-2xl bg-card px-4 py-4 active:opacity-80"
    >
      <View
        className="mr-3 size-9 items-center justify-center rounded-full"
        style={{ backgroundColor: colors.tile }}
      >
        <Ionicons name="analytics-outline" size={18} color={colors.accent} />
      </View>

      <View className="min-w-0 flex-1 pr-3">
        <Text className="text-sm font-medium text-foreground">
          Planejamento mensal
        </Text>
        <Text className="pt-0.5 text-xs text-muted">
          Compare seus gastos fixos com o gasto real do mês.
        </Text>
      </View>

      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
    </Pressable>
  );
}
