import { Pressable, StyleSheet, View } from "react-native";

import { colors, radius, spacing } from "../../theme";
import { Dot } from "../primitives/Badge";
import { Mono, Text } from "../primitives/Text";

/**
 * "Baglanti kayitlari" karti. Kapali baslar; hata durumunda ekranlar `expanded`
 * bayragini true gecerek kendiliginden acar (tasarim: 01.1 -> 01.3).
 */
export function LogPanel({ title = "Bağlantı kayıtları", lines = [], expanded, onToggle, tone = "neutral", style }) {
  const dotColor = tone === "danger" ? colors.danger : expanded ? colors.success : colors.borderStrong;
  const borderColor = tone === "danger" ? colors.dangerBorder : colors.line;

  return (
    <View style={[styles.panel, { borderColor }, style]}>
      <Pressable accessibilityRole="button" onPress={onToggle} style={styles.header}>
        <View style={styles.headerLeft}>
          <Dot color={dotColor} size={7} />
          <Text variant="bodySm" color={tone === "danger" ? colors.ink : colors.inkMuted}>
            {title}
          </Text>
        </View>
        <Text variant="subtitle" color={colors.inkDisabled}>
          {expanded ? "⌃" : "⌄"}
        </Text>
      </Pressable>

      {expanded ? (
        <View style={styles.lines}>
          {lines.map((line, index) => (
            <Mono key={`${line.text}-${index}`} variant="log" color={line.color || colors.inkFaint}>
              {line.text}
            </Mono>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderRadius: radius.buttonLg,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    gap: spacing.sm + 2,
  },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: spacing.sm + 2 },
  lines: { gap: 2 },
});
