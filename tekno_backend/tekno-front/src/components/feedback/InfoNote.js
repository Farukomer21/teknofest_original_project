import { StyleSheet, View } from "react-native";

import { colors, radius, spacing } from "../../theme";
import { Text } from "../primitives/Text";

const TONES = {
  info: { bg: colors.card, border: colors.line, icon: colors.info, text: colors.inkMuted },
  warning: { bg: colors.warningSurface, border: colors.warningBorder, icon: colors.accentText, text: colors.warningText },
};

/** Akisi kesmeyen bilgi/uyari notu. Hata degil — sadece baglam. */
export function InfoNote({ children, tone = "info", glyph = "i", style }) {
  const palette = TONES[tone];
  return (
    <View style={[styles.note, { backgroundColor: palette.bg, borderColor: palette.border }, style]}>
      <Text variant="caption" color={palette.icon}>
        {glyph}
      </Text>
      <Text variant="caption" color={palette.text} style={styles.text}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  note: {
    flexDirection: "row",
    gap: spacing.md - 1,
    alignItems: "flex-start",
    borderWidth: 1,
    borderRadius: radius.tile + 6,
    paddingVertical: spacing.md + 2,
    paddingHorizontal: spacing.lg,
  },
  text: { flex: 1 },
});
