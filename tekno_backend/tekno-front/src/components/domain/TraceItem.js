import { StyleSheet, View } from "react-native";

import { colors, radius, spacing } from "../../theme";
import { Dot } from "../primitives/Badge";
import { Mono, Text } from "../primitives/Text";

const STATUS_COLOR = {
  success: colors.success,
  error: colors.danger,
  info: colors.info,
};

/** Trace listesindeki tek satir (tasarim: 06.0). Hatalar kirmizi cerceveli. */
export function TraceItem({ entry }) {
  const tone = STATUS_COLOR[entry.status] ?? colors.inkFaint;
  const isError = entry.status === "error";

  return (
    <View style={[styles.item, isError && styles.itemError]}>
      <View style={styles.head}>
        <Dot color={tone} size={7} />
        <Text variant="bodySm" style={styles.label}>
          {entry.label}
        </Text>
        <Mono variant="caption" color={tone}>
          {entry.code}
        </Mono>
      </View>
      <Mono variant="caption">
        {entry.at}
        {entry.meta ? ` · ${entry.meta}` : ""}
      </Mono>
    </View>
  );
}

const styles = StyleSheet.create({
  item: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.buttonLg,
    paddingVertical: spacing.md + 2,
    paddingHorizontal: spacing.lg,
    gap: 7,
  },
  itemError: { borderColor: colors.dangerBorder },
  head: { flexDirection: "row", alignItems: "center", gap: spacing.sm + 2 },
  label: { flex: 1 },
});
