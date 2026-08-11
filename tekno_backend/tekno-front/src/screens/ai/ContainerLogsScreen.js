import * as Clipboard from "expo-clipboard";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import { Button, Card, KeyValueRow, Mono, Screen, Spinner, TabHeader, Text } from "../../components";
import { usePipeline } from "../../context/PipelineContext";
import { useApi } from "../../context/ScenarioContext";
import { colors, spacing } from "../../theme";
import { formatClock } from "../../utils/format";

/**
 * 05.2'deki "Konteyner loglarini gor" aksiyonunun hedefi.
 *
 * Konteynerin GERCEK stdout/stderr'i gosterilir: `aiRunner` cikti akislarini
 * zaten topluyordu, backend'e GET /api/video/logs/:executionId eklenerek disa
 * acildi. Onceden bu ekran sabit, uydurma satirlar gosteriyordu — ustelik her
 * zaman "OOM ile olduruldu" diyordu, gercek hatayla ilgisi olmadan.
 *
 * Cikis kodu gizlenmiyor; teknik juri icin en degerli bilgi o satir.
 */
export function ContainerLogsScreen({ navigation }) {
  const { upload } = usePipeline();
  const api = useApi();

  const [state, setState] = useState({ status: "LOADING", data: null, error: null });

  const load = useCallback(async () => {
    if (!upload.executionId) {
      setState({ status: "EMPTY", data: null, error: null });
      return;
    }
    setState((current) => ({ ...current, status: "LOADING" }));
    try {
      const data = await api.getLogs(upload.executionId);
      setState({ status: "READY", data, error: null });
    } catch (error) {
      setState({ status: "FAILED", data: null, error: error.message });
    }
  }, [api, upload.executionId]);

  useEffect(() => {
    load();
  }, [load]);

  const lines = state.data?.lines ?? [];
  const asText = lines.join("\n");

  return (
    <Screen
      header={
        <TabHeader
          title="Konteyner logları"
          action={<Button title="Kapat" variant="secondary" size="sm" onPress={() => navigation.goBack()} />}
        />
      }
    >
      {state.status === "READY" ? (
        <Card padding={spacing.lg}>
          <View style={styles.rows}>
            <KeyValueRow label="İmaj" value={state.data.image ?? "—"} />
            <KeyValueRow label="Başlangıç" value={formatClock(state.data.startedAt)} />
            <KeyValueRow label="Bitiş" value={formatClock(state.data.finishedAt)} />
            <KeyValueRow
              label="Çıkış kodu"
              value={state.data.exitCode === null ? "—" : String(state.data.exitCode)}
              valueColor={state.data.exitCode === 0 ? colors.success : colors.danger}
            />
          </View>
        </Card>
      ) : null}

      <Card padding={spacing.lg}>
        <View style={styles.head}>
          <Mono variant="label">STDOUT / STDERR</Mono>
          {state.status === "READY" ? (
            <Mono variant="caption" color={colors.inkGhost}>
              {lines.length} satır
            </Mono>
          ) : null}
        </View>

        <Card padding={spacing.md} style={styles.logBody}>
          {state.status === "LOADING" ? (
            <View style={styles.center}>
              <Spinner size={16} />
            </View>
          ) : state.status === "FAILED" ? (
            <Mono variant="log" color={colors.danger}>
              {state.error}
            </Mono>
          ) : lines.length ? (
            <Mono variant="log" color={colors.inkMuted}>
              {asText}
            </Mono>
          ) : (
            <Text variant="bodySm" color={colors.inkGhost}>
              {state.status === "EMPTY" ? "Henüz bir çalıştırma yok." : "Konteyner çıktı üretmedi."}
            </Text>
          )}
        </Card>

        <Button title="Yenile" variant="secondary" size="sm" onPress={load} />
        {lines.length ? (
          <Button
            title="Logları kopyala"
            variant="quiet"
            size="sm"
            onPress={() => Clipboard.setStringAsync(asText)}
          />
        ) : null}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  rows: { gap: spacing.sm },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  logBody: { backgroundColor: colors.surface, borderWidth: 0 },
  center: { alignItems: "center", paddingVertical: spacing.md },
});
