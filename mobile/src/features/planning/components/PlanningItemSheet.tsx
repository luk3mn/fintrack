import { useMemo, useRef, useState, type ComponentRef } from "react";
import { Alert, Pressable, Text, TextInput, View } from "react-native";
import { AppBottomSheet } from "@/components/ui/AppBottomSheet";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { SPENDING_CATEGORY_OPTIONS } from "@/lib/categories";
import { formatBRL, parseBRLCents } from "@/lib/money";
import type { PlanItem, PlanItemInput } from "@/lib/planning";
import { normalizeText } from "@/lib/transactions";
import { useThemeColors } from "@/theme/tokens";

type Props = {
  visible: boolean;
  /** Item being edited, or `null` when creating a new one. */
  item: PlanItem | null;
  onDismiss: () => void;
  onSave: (input: PlanItemInput) => void;
  onDelete: (id: string) => void;
};

export function PlanningItemSheet({
  visible,
  item,
  onDismiss,
  onSave,
  onDelete,
}: Props) {
  const colors = useThemeColors();
  const amountRef = useRef<ComponentRef<typeof TextInput>>(null);
  // The parent remounts this sheet with a new key whenever it opens, so the
  // initial values below are always fresh.
  const [name, setName] = useState(item?.name ?? "");
  const [amount, setAmount] = useState(
    item ? formatBRL(item.amountCents).replace("R$", "").trim() : "",
  );
  const [category, setCategory] = useState<string | null>(
    item?.category ?? null,
  );
  const [error, setError] = useState<string | undefined>();

  const options = useMemo(() => {
    const set = new Set(SPENDING_CATEGORY_OPTIONS);
    if (item?.category) set.add(item.category);
    return [...set].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [item]);

  const amountCents = parseBRLCents(amount);
  const validAmount = amountCents !== undefined && amountCents > 0;

  const handleSave = () => {
    if (name.trim().length === 0) {
      setError("Dê um nome para este gasto.");
      return;
    }
    if (!validAmount || amountCents === undefined) {
      setError("Informe um valor maior que zero.");
      return;
    }

    onSave({ name, category, amountCents });
  };

  const handleDelete = () => {
    if (!item) return;

    Alert.alert(
      "Excluir gasto fixo?",
      `${item.name} será removido do planejamento de todos os meses.`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Excluir",
          style: "destructive",
          onPress: () => onDelete(item.id),
        },
      ],
    );
  };

  return (
    <AppBottomSheet
      visible={visible}
      onDismiss={onDismiss}
      title={item ? "Editar gasto fixo" : "Novo gasto fixo"}
      subtitle={
        item
          ? "O ajuste vale para todos os meses."
          : "Aluguel, almoço, assinaturas: o que você espera gastar todo mês."
      }
      contentPadding={16}
      footer={
        <View className="gap-1">
          <Button
            title={item ? "Salvar alterações" : "Adicionar ao plano"}
            onPress={handleSave}
          />
          {item ? (
            <Pressable
              accessibilityRole="button"
              onPress={handleDelete}
              className="py-2 active:opacity-60"
            >
              <Text
                className="text-center text-sm font-medium"
                style={{ color: colors.danger }}
              >
                Excluir gasto fixo
              </Text>
            </Pressable>
          ) : null}
        </View>
      }
    >
      <View className="gap-5">
        <TextField
          label="Nome do gasto"
          value={name}
          onChangeText={(value) => {
            setName(value);
            setError(undefined);
          }}
          placeholder="Aluguel, almoço, internet..."
          returnKeyType="next"
          maxLength={60}
          onSubmitEditing={() => amountRef.current?.focus()}
          submitBehavior="submit"
        />

        <TextField
          inputRef={amountRef}
          label="Valor mensal"
          value={amount}
          onChangeText={(value) => {
            setAmount(value);
            setError(undefined);
          }}
          placeholder="0,00"
          keyboardType="decimal-pad"
          returnKeyType="done"
        />

        <View className="gap-2">
          <Text className="text-xs font-medium" style={{ color: colors.muted }}>
            Categoria (opcional)
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {[null, ...options].map((option) => {
              const label = option ?? "Sem categoria";
              const selected =
                option === null
                  ? category === null
                  : category !== null &&
                    normalizeText(category) === normalizeText(option);

              return (
                <Pressable
                  key={label}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setCategory(option);
                    setError(undefined);
                  }}
                  className={`rounded-full px-3 py-1.5 ${
                    selected ? "bg-primary" : "border border-border bg-card"
                  } active:opacity-70`}
                >
                  <Text
                    className={`text-xs ${
                      selected
                        ? "font-medium text-primary-foreground"
                        : "text-muted"
                    }`}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text className="text-[11px]" style={{ color: colors.muted }}>
            Com categoria, o planejado entra na comparação por categoria com o
            gasto real.
          </Text>
        </View>

        {error ? (
          <Text className="-mt-2 text-xs" style={{ color: colors.danger }}>
            {error}
          </Text>
        ) : null}
      </View>
    </AppBottomSheet>
  );
}
