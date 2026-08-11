import { StyleSheet, View } from "react-native";

import { colors, radius, spacing } from "../../theme";
import { Mono, Text } from "../primitives/Text";

/**
 * Tasarim kurali: her hata karti uc parca — kod, tek cumlelik sebep, tek aksiyon.
 * `children` aksiyon butonlarini alir.
 */
export function ErrorCard({ title, message, code, tone = "danger", children, style }) {
  const palette = tone === "warning" ? WARNING : DANGER;
  return (
    <View style={[styles.container, { backgroundColor: palette.bg, borderColor: palette.border }, style]}>
      <View style={styles.head}>
        <View style={[styles.icon, { backgroundColor: palette.iconBg }]}>
          <Text variant="caption" color={palette.iconFg} style={styles.iconGlyph}>
            {palette.glyph}
          </Text>
        </View>
        <View style={styles.body}>
          <Text variant="subtitle" color={palette.title}>
            {title}
          </Text>
          <Text variant="bodySm" color={palette.text}>
            {message}
          </Text>
          {code ? (
            <Mono variant="caption" color={palette.code}>
              {code}
            </Mono>
          ) : null}
        </View>
      </View>
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

const DANGER = {
  bg: colors.dangerSurface,
  border: colors.dangerBorder,
  iconBg: colors.danger,
  iconFg: colors.white,
  glyph: "!",
  title: colors.dangerTitle,
  text: colors.dangerText,
  code: colors.dangerMono,
};

const WARNING = {
  bg: colors.warningSurface,
  border: colors.warningBorder,
  iconBg: colors.accent,
  iconFg: colors.ink,
  glyph: "↓",
  title: colors.warningText,
  text: colors.warningText,
  code: colors.warningMono,
};

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: radius.card,
    padding: spacing.xl,
    gap: spacing.lg - 2,
  },
  head: { flexDirection: "row", gap: spacing.md + 1 },
  icon: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  iconGlyph: { fontWeight: "700" },
  body: { flex: 1, gap: spacing.xs + 2 },
  actions: { gap: spacing.sm + 1 },
});
