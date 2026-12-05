import { Ionicons } from "@expo/vector-icons";
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
} from "expo-camera";
import { useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { ApiError } from "@/api/client";
import { fetchReceipt } from "@/api/receipts";
import { Button } from "@/components/ui/Button";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { TextField } from "@/components/ui/TextField";
import { formatBRL } from "@/lib/money";
import { recordReceipt } from "@/lib/purchaseHistory";
import {
  extractAccessKey,
  extractReceiptHtml,
  isParaReceipt,
  normalizeReceiptInput,
  paraReceiptRequiresCaptcha,
  ReceiptFetchError,
  receiptFromHtml,
  type Receipt,
} from "@/lib/receipts";
import {
  formatQuantity,
  loadShoppingList,
  mergeReceiptItems,
  saveShoppingList,
} from "@/lib/shoppingList";
import { useThemeColors } from "@/theme/tokens";

const TOP_PADDING = 24;

/**
 * The Pará portal protects version 3 QR codes with Cloudflare Turnstile. The
 * challenge only runs on the portal's own domain, so the app loads the real
 * page in a WebView, waits for the receipt and clears the previous one first.
 */
const CLEAR_STORED_RECEIPT = `
  try { localStorage.removeItem("notaCompleta"); } catch (e) {}
  true;
`;

/**
 * The Pará SPA stores the DANFE HTML in `notaCompleta` before routing to
 * `#/resumo`. Poll for it (and for the summary iframe as a fallback) and hand
 * the HTML back to React Native.
 */
const READ_STORED_RECEIPT = `
  (function () {
    var sent = false;

    function read() {
      try {
        var stored = localStorage.getItem("notaCompleta");
        if (stored && stored.indexOf("tabResult") !== -1) return stored;
      } catch (e) {}

      try {
        var frame = document.getElementById("nota_iframe");
        var doc = frame && (frame.contentDocument || (frame.contentWindow && frame.contentWindow.document));
        if (doc && doc.documentElement) {
          var html = doc.documentElement.outerHTML || "";
          if (html.indexOf("tabResult") !== -1) return html;
        }
      } catch (e) {}

      return "";
    }

    function check() {
      if (sent) return;
      var html = read();
      if (!html) return;
      sent = true;
      window.ReactNativeWebView.postMessage(
        JSON.stringify({ kind: "receipt", html: html })
      );
    }

    check();
    var timer = setInterval(check, 800);
    setTimeout(function () { clearInterval(timer); }, 180000);
  })();
  true;
`;

/**
 * Keeps the captcha inside the WebView. Only the state portal and the
 * challenge provider are loaded there; anything else opens in the browser.
 */
function isChallengePage(url: string) {
  if (
    url.startsWith("about:") ||
    url.startsWith("data:") ||
    url.startsWith("blob:")
  ) {
    return true;
  }

  try {
    const host = new URL(url).hostname.toLowerCase();

    return (
      host === "sefa.pa.gov.br" ||
      host.endsWith(".sefa.pa.gov.br") ||
      host.endsWith(".cloudflare.com")
    );
  } catch {
    return false;
  }
}

function messageForError(error: unknown) {
  if (error instanceof ReceiptFetchError) {
    if (error.code === "captcha_required") {
      return "A SEFAZ-PA pediu uma verificação de segurança. Abra o cupom novamente.";
    }

    return error.message;
  }

  if (error instanceof ApiError) {
    if (error.status === 422) {
      return "Não consegui ler o layout deste cupom. O portal do seu estado ainda não é suportado.";
    }
    if (error.status === 502) {
      return "A SEFAZ não respondeu. Tente de novo em alguns instantes.";
    }
    if (error.status === 400) {
      return "Link inválido. Copie novamente o link do QR code do cupom.";
    }
    if (error.status === 401 || error.status === 403) {
      return "Sua sessão expirou. Entre novamente para importar o cupom.";
    }
  }

  return "Não foi possível importar o cupom agora.";
}

function formatIssuedAt(issuedAt: string | null) {
  if (!issuedAt) return null;

  const date = new Date(`${issuedAt}T12:00:00`);

  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString("pt-BR");
}

export function ReceiptImportScreen() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const scanLock = useRef(false);

  const [url, setUrl] = useState("");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [captcha, setCaptcha] = useState<{
    url: string;
    accessKey: string;
  } | null>(null);
  const [captchaLoading, setCaptchaLoading] = useState(false);
  const [captchaError, setCaptchaError] = useState<string | undefined>();

  const finishReceipt = useCallback(async (parsed: Receipt, link: string) => {
    setReceipt(parsed);
    setUrl(link);
    setError(undefined);
    await recordReceipt(parsed);
  }, []);

  const openCaptcha = useCallback((link: string, accessKey: string) => {
    setError(undefined);
    setCaptchaError(undefined);
    setCaptchaLoading(true);
    setCaptcha({ url: link, accessKey });
  }, []);

  const closeCaptcha = useCallback(() => {
    setCaptcha(null);
    setCaptchaLoading(false);
    setCaptchaError(undefined);
  }, []);

  const handleCaptchaMessage = useCallback(
    (event: WebViewMessageEvent) => {
      if (!captcha) return;

      let payload: { kind?: unknown; html?: unknown };

      try {
        payload = JSON.parse(event.nativeEvent.data) as typeof payload;
      } catch {
        return;
      }

      if (payload.kind !== "receipt" || typeof payload.html !== "string") {
        return;
      }

      const html = extractReceiptHtml(payload.html);
      const parsed = html
        ? receiptFromHtml(html, captcha.url, captcha.accessKey)
        : null;

      if (!parsed) {
        setCaptchaError(
          "O cupom abriu, mas não consegui ler os itens. Feche e tente novamente.",
        );
        return;
      }

      setCaptcha(null);
      setCaptchaLoading(false);
      void finishReceipt(parsed, captcha.url);
    },
    [captcha, finishReceipt],
  );

  const lookup = useCallback(
    async (value: string) => {
      const link = normalizeReceiptInput(value);

      if (!link) {
        setError(
          extractAccessKey(value)
            ? "Por enquanto só consigo consultar cupons do Pará pela chave. Cole o link completo do QR code."
            : "Cole o link do QR code ou a chave de 44 dígitos do cupom.",
        );
        return;
      }

      if (isParaReceipt(link)) {
        const accessKey = extractAccessKey(link);

        if (!accessKey) {
          setError(
            "O link do QR code não trouxe a chave da nota. Escaneie o QR novamente ou cole a chave de 44 dígitos.",
          );
          return;
        }

        if (paraReceiptRequiresCaptcha(link)) {
          openCaptcha(link, accessKey);
          return;
        }
      }

      setLoading(true);
      setError(undefined);

      try {
        const parsed = await fetchReceipt(link);
        await finishReceipt(parsed, link);
      } catch (lookupError) {
        if (
          lookupError instanceof ReceiptFetchError &&
          lookupError.code === "captcha_required" &&
          isParaReceipt(link)
        ) {
          const accessKey = extractAccessKey(link);

          if (accessKey) {
            openCaptcha(link, accessKey);
            return;
          }
        }

        setError(messageForError(lookupError));
      } finally {
        setLoading(false);
      }
    },
    [finishReceipt, openCaptcha],
  );

  const handleBarcodeScanned = useCallback(
    (result: BarcodeScanningResult) => {
      if (scanLock.current || loading || captcha) return;
      scanLock.current = true;
      void lookup(result.data).finally(() => {
        scanLock.current = false;
      });
    },
    [captcha, loading, lookup],
  );

  const applyToShoppingList = async () => {
    if (!receipt) return;

    setApplying(true);

    try {
      const list = await loadShoppingList();
      const merged = mergeReceiptItems(list, receipt.items);
      await saveShoppingList(merged.list);

      Alert.alert(
        "Preços atualizados",
        `${merged.updated} ${
          merged.updated === 1 ? "preço atualizado" : "preços atualizados"
        } e ${merged.added} ${
          merged.added === 1 ? "item novo" : "itens novos"
        } na lista.`,
        [{ text: "Ver lista", onPress: () => router.back() }],
      );
    } finally {
      setApplying(false);
    }
  };

  const reset = () => {
    setReceipt(null);
    setUrl("");
    setError(undefined);
    setCaptcha(null);
  };

  const issuedAt = receipt ? formatIssuedAt(receipt.issuedAt) : null;

  return (
    <>
      <ScrollView
        className="flex-1 bg-background"
        contentContainerStyle={{
          paddingTop: insets.top > 0 ? insets.top + 12 : TOP_PADDING,
          paddingBottom: insets.bottom + 40,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View className="px-4">
          <View className="flex-row items-center gap-3">
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Voltar"
              className="p-1 active:opacity-70"
            >
              <Ionicons
                name="chevron-back"
                size={20}
                color={colors.foreground}
              />
            </Pressable>
            <View className="min-w-0 flex-1">
              <Text className="text-2xl font-semibold text-foreground">
                Importar cupom
              </Text>
            </View>
          </View>

          <Text className="pt-2 text-xs text-muted">
            Leia o QR code da NFC-e ou cole o link ou a chave. Os preços vêm do
            cupom, sem estimativa.
          </Text>

          {receipt ? (
            <>
              <View className="pt-4">
                <View
                  className="rounded-3xl px-4 py-4"
                  style={{ backgroundColor: colors.card }}
                >
                  <View className="flex-row items-start justify-between gap-3">
                    <View className="min-w-0 flex-1">
                      <Text
                        numberOfLines={2}
                        className="text-base font-semibold text-foreground"
                      >
                        {receipt.merchant ?? "Cupom fiscal"}
                      </Text>
                      <Text className="pt-1 text-xs text-muted">
                        {issuedAt ? `${issuedAt} · ` : ""}
                        {receipt.items.length}{" "}
                        {receipt.items.length === 1 ? "item" : "itens"}
                      </Text>
                    </View>
                    <View
                      className="rounded-full px-2.5 py-1"
                      style={{ backgroundColor: `${colors.primary}22` }}
                    >
                      <Text
                        className="text-[10px] font-semibold"
                        style={{ color: colors.primary }}
                      >
                        NFC-e
                      </Text>
                    </View>
                  </View>

                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                    className="pt-3 text-2xl font-semibold text-foreground"
                  >
                    {formatBRL(receipt.totalCents)}
                  </Text>
                  <Text className="pt-0.5 text-[11px] text-muted">
                    Total do cupom
                  </Text>
                </View>
              </View>

              <View className="pt-6">
                <SectionTitle title="Itens do cupom" />
              </View>

              <View
                className="mt-3 overflow-hidden rounded-2xl"
                style={{ backgroundColor: colors.card }}
              >
                {receipt.items.map((item, index) => (
                  <View
                    key={`${item.name}-${index}`}
                    className={`flex-row items-center gap-3 px-3 py-2.5 ${
                      index > 0 ? "border-t" : ""
                    }`}
                    style={
                      index > 0 ? { borderTopColor: colors.border } : undefined
                    }
                  >
                    <View className="min-w-0 flex-1">
                      <Text
                        numberOfLines={2}
                        className="text-sm font-medium text-foreground"
                      >
                        {item.name}
                      </Text>
                      <Text
                        numberOfLines={1}
                        className="pt-0.5 text-[11px] text-muted"
                      >
                        {formatQuantity(item.quantity)} {item.unit} ·{" "}
                        {formatBRL(item.unitPriceCents)}/{item.unit}
                      </Text>
                    </View>
                    <Text className="text-xs font-medium text-foreground">
                      {formatBRL(item.totalCents)}
                    </Text>
                  </View>
                ))}
              </View>

              <View className="gap-2 pt-4">
                <Button
                  title="Atualizar preços da lista"
                  onPress={applyToShoppingList}
                  loading={applying}
                />
                <Button
                  title="Importar outro cupom"
                  variant="secondary"
                  onPress={reset}
                />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push("/purchase-history")}
                  className="items-center py-2 active:opacity-60"
                >
                  <Text
                    className="text-sm font-medium"
                    style={{ color: colors.primary }}
                  >
                    Ver histórico de compras
                  </Text>
                </Pressable>
              </View>

              <Text className="px-1 pt-3 text-[11px] text-muted">
                O cupom fica salvo no seu histórico de compras neste aparelho.
              </Text>
            </>
          ) : (
            <>
              <View className="pt-4">
                <View
                  className="overflow-hidden rounded-3xl"
                  style={{ backgroundColor: colors.card }}
                >
                  {permission?.granted ? (
                    <View className="h-64">
                      <CameraView
                        style={{ flex: 1 }}
                        facing="back"
                        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                        onBarcodeScanned={
                          loading ? undefined : handleBarcodeScanned
                        }
                      />
                      <View
                        pointerEvents="none"
                        className="absolute bottom-0 left-0 right-0 top-0 items-center justify-center"
                      >
                        <View
                          className="size-48 rounded-3xl border-2"
                          style={{ borderColor: `${colors.primary}cc` }}
                        />
                      </View>
                    </View>
                  ) : (
                    <View className="items-center px-6 py-8">
                      <View
                        className="size-12 items-center justify-center rounded-full"
                        style={{ backgroundColor: colors.tile }}
                      >
                        {permission ? (
                          <Ionicons
                            name="qr-code-outline"
                            size={22}
                            color={colors.accent}
                          />
                        ) : (
                          <ActivityIndicator color={colors.muted} />
                        )}
                      </View>
                      <Text className="pt-3 text-base font-semibold text-foreground">
                        {permission ? "Câmera desativada" : "Preparando câmera"}
                      </Text>
                      {permission ? (
                        <>
                          <Text className="pt-1 text-center text-xs text-muted">
                            Permita o acesso para ler o QR code do cupom fiscal.
                          </Text>
                          <View className="w-full gap-2 pt-4">
                            {permission.canAskAgain ? (
                              <Button
                                title="Permitir câmera"
                                onPress={() => void requestPermission()}
                              />
                            ) : (
                              <Button
                                title="Abrir ajustes"
                                onPress={() => void Linking.openSettings()}
                              />
                            )}
                          </View>
                        </>
                      ) : null}
                    </View>
                  )}
                </View>
              </View>

              <View className="pt-5">
                <TextField
                  label="Link do QR code ou chave de acesso"
                  value={url}
                  onChangeText={(value) => {
                    setUrl(value);
                    setError(undefined);
                  }}
                  placeholder="https://nfce... ou 44 dígitos"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  returnKeyType="go"
                  onSubmitEditing={() => void lookup(url)}
                />
                {error ? (
                  <Text
                    className="pt-2 text-xs"
                    style={{ color: colors.danger }}
                  >
                    {error}
                  </Text>
                ) : null}
                <View className="pt-3">
                  <Button
                    title="Buscar cupom"
                    onPress={() => void lookup(url)}
                    loading={loading}
                    disabled={!url.trim()}
                  />
                </View>
              </View>

              <Text className="px-1 pt-4 text-[11px] text-muted">
                A consulta abre o portal da SEFAZ no seu aparelho. No Pará,
                conclua a verificação de segurança para importar o cupom.
              </Text>
            </>
          )}
        </View>
      </ScrollView>

      <Modal
        visible={captcha !== null}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={closeCaptcha}
      >
        <View
          className="flex-1 bg-background"
          style={{ paddingTop: insets.top > 0 ? insets.top : 12 }}
        >
          <View className="flex-row items-start gap-3 px-4 py-3">
            <Pressable
              onPress={closeCaptcha}
              accessibilityRole="button"
              accessibilityLabel="Fechar verificação"
              className="p-1 active:opacity-70"
            >
              <Ionicons name="close" size={22} color={colors.foreground} />
            </Pressable>
            <View className="min-w-0 flex-1">
              <Text className="text-base font-semibold text-foreground">
                Verificação da SEFAZ-PA
              </Text>
              <Text className="pt-0.5 text-xs text-muted">
                Conclua a verificação de segurança para importar o cupom.
              </Text>
            </View>
            {captchaLoading ? (
              <ActivityIndicator color={colors.primary} />
            ) : null}
          </View>

          {captchaError ? (
            <Text
              className="px-4 pb-2 text-xs"
              style={{ color: colors.danger }}
            >
              {captchaError}
            </Text>
          ) : null}

          {captcha ? (
            <View
              className="flex-1 overflow-hidden"
              style={{ backgroundColor: "#fff" }}
            >
              <WebView
                source={{ uri: captcha.url }}
                style={{ flex: 1 }}
                javaScriptEnabled
                domStorageEnabled
                sharedCookiesEnabled
                thirdPartyCookiesEnabled
                injectedJavaScriptBeforeContentLoaded={CLEAR_STORED_RECEIPT}
                injectedJavaScript={READ_STORED_RECEIPT}
                onMessage={handleCaptchaMessage}
                onLoadStart={() => setCaptchaLoading(true)}
                onLoadEnd={() => setCaptchaLoading(false)}
                onError={() => {
                  setCaptchaLoading(false);
                  setCaptchaError(
                    "Não consegui abrir o portal da SEFAZ-PA. Verifique sua conexão e tente de novo.",
                  );
                }}
                onShouldStartLoadWithRequest={(request) => {
                  if (isChallengePage(request.url)) {
                    return true;
                  }

                  void Linking.openURL(request.url).catch(() => {});
                  return false;
                }}
                setSupportMultipleWindows={false}
                mixedContentMode="never"
              />
            </View>
          ) : null}
        </View>
      </Modal>
    </>
  );
}
