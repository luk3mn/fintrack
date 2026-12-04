import { useMemo, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { AppBottomSheet } from "@/components/ui/AppBottomSheet";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import type { Budget } from "@/lib/budgets";
import { SPENDING_CATEGORY_OPTIONS } from "@/lib/categories";
import { formatBRL, parseBRLCents } from "@/lib/money";
import { normalizeText } from "@/lib/transactions";
import { useThemeColors } from "@/theme/tokens";
import type { Cents } from "@/types/domain";

type Props = {
  visible: boolean;
  /** Budget being edited, or `null` when creating a new one. */
  budget: Budget | null;
  /** Real spending of the edited category in the selected month. */
  spent: Cents;
  /** Categories that already have a budget, so they cannot be duplicated. */
  usedCategories: string[];
  onDismiss: () => void;
  onSave: (category: string, limitCents: Cents) => void;
  onDelete: (id: string) => void;
};

export function BudgetFormSheet({
  visible,
  budget,
  spent,
  usedCategories,
  onDismiss,
  onSave,
  onDelete,
}: Props) {
  const colors = useThemeColors();
  // The parent remounts this sheet with a new key whenever it opens, so the
  // initial values below are always fresh.
  const [category, setCategory] = useState(budget?.category ?? "");
  const [limit, setLimit] = useState(
    budget ? formatBRL(budget.limitCents).replace("R$", "").trim() : "",
  );
  const [error, setError] = useState<string | undefined>();

  const options = useMemo(() => {
    const set = new Set(SPENDING_CATEGORY_OPTIONS);
    if (budget) set.add(budget.category);
    return [...set].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [budget]);

  const used = useMemo(
    () => new Set(usedCategories.map(normalizeText)),
    [usedCategories],
  );
  const currentKey = normalizeText(budget?.category ?? "");

  const limitCents = parseBRLCents(limit);
  const validLimit = limitCents !== undefined && limitCents > 0;

  const handleSave = () => {
    if (!category) {
      setError("Escolha uma categoria.");
      return;
    }
    if (!validLimit || limitCents === undefined) {
      setError("Informe um limite maior que zero.");
      return;
    }

    onSave(category, limitCents);
  };

  const handleDelete = () => {
    if (!budget) return;

    Alert.alert(
      "Excluir orçamento?",
      `O limite de ${budget.category} será removido.`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Excluir",
          style: "destructive",
          onPress: () => onDelete(budget.id),
        },
      ],
    );
  };

  return (
    <AppBottomSheet
      visible={visible}
      onDismiss={onDismiss}
      title={budget ? "Editar orçamento" : "Novo orçamento"}
      subtitle={
        budget
          ? "Ajuste o limite desta categoria."
          : "Defina quanto você quer gastar por mês."
      }
      contentPadding={16}
      footer={
        <View className="gap-1">
          <Button
            title={budget ? "Salvar alterações" : "Criar orçamento"}
            onPress={handleSave}
          />
          {budget ? (
            <Pressable
              accessibilityRole="button"
              onPress={handleDelete}
              className="py-2 active:opacity-60"
            >
              <Text
                className="text-center text-sm font-medium"
                style={{ color: colors.danger }}
              >
                Excluir orçamento
              </Text>
            </Pressable>
          ) : null}
        </View>
      }
    >
      <View className="gap-5">
        <View className="gap-2">
          <Text className="text-xs font-medium" style={{ color: colors.muted }}>
            Categoria
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {options.map((option) => {
              const key = normalizeText(option);
              const selected = key === normalizeText(category);
              const disabled = used.has(key) && key !== currentKey;

              return (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  accessibilityState={{ selected, disabled }}
                  disabled={disabled}
                  onPress={() => {
                    setCategory(option);
                    setError(undefined);
                  }}
                  className={`rounded-full px-3 py-1.5 ${
                    selected ? "bg-primary" : "border border-border bg-card"
                  } ${disabled ? "opacity-40" : "active:opacity-70"}`}
                >
                  <Text
                    className={`text-xs ${
                      selected
                        ? "font-medium text-primary-foreground"
                        : "text-muted"
                    }`}
                  >
                    {option}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <TextField
          label="Limite mensal"
          value={limit}
          onChangeText={(value) => {
            setLimit(value);
            setError(undefined);
          }}
          placeholder="0,00"
          keyboardType="decimal-pad"
          returnKeyType="done"
        />

        {budget ? (
          <Text className="-mt-2 text-xs" style={{ color: colors.muted }}>
            Gasto atual nesta categoria: {formatBRL(spent)}
          </Text>
        ) : null}

        {error ? (
          <Text className="-mt-2 text-xs" style={{ color: colors.danger }}>
            {error}
          </Text>
        ) : null}
      </View>
    </AppBottomSheet>
  );
}
