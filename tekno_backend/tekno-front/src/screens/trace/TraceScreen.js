import * as Clipboard from "expo-clipboard";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import {
  Button,
  ButtonRow,
  Card,
  Screen,
  SegmentedControl,
  Spacer,
  TabHeader,
  Text,
  TraceItem,
} from "../../components";
import { useTrace } from "../../context/TraceContext";
import { colors, spacing } from "../../theme";

/**
 * 06.0 · TRACE
 * Tum akis tek listede, hatalar dahil. Sunum sirasinda "ne oldu" sorusuna
 * tek ekranla cevap verir.
 */
export function TraceScreen() {
  const { entries, asText } = useTrace();
  const [filter, setFilter] = useState("all");

  const visible = useMemo(
    () => (filter === "errors" ? entries.filter((entry) => entry.status === "error") : entries),
    [entries, filter]
  );

  const header = (
    <TabHeader
      title="Trace"
      action={
        <SegmentedControl
          compact
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "Tümü" },
            { value: "errors", label: "Hatalar" },
          ]}
        />
      }
    />
  );

  return (
    <Screen header={header} contentStyle={styles.content}>
      {visible.length === 0 ? (
        <Card padding={spacing.xl}>
          <Text variant="strong">{filter === "errors" ? "Hata kaydı yok" : "Henüz kayıt yok"}</Text>
          <Text variant="bodySm" color={colors.inkMuted}>
            Akıştaki her istek — başarılı ya da hatalı — bu listeye yazılır.
          </Text>
        </Card>
      ) : (
        <View style={styles.list}>
          {visible.map((entry) => (
            <TraceItem key={entry.id} entry={entry} />
          ))}
        </View>
      )}

      <Spacer />

      <ButtonRow style={styles.actions}>
        <Button
          title="Trace'i dışa aktar"
          variant="secondary"
          size="sm"
          style={styles.flex}
          onPress={() => Clipboard.setStringAsync(asText())}
        />
        <Button title="Lifebox'a gönder" size="sm" style={styles.flex} onPress={() => Clipboard.setStringAsync(asText())} />
      </ButtonRow>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.sm + 2, flexGrow: 1 },
  list: { gap: spacing.sm + 2 },
  actions: { paddingTop: spacing.md },
  flex: { flex: 1 },
});
