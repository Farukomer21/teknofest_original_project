import { StyleSheet, View } from "react-native";

import { colors, radius, spacing } from "../../theme";
import { Badge } from "./Badge";
import { Mono } from "./Text";

const TONE_BORDERS = {
  default: { borderColor: colors.line, borderWidth: 1 },
  success: { borderColor: colors.success, borderWidth: 1.5 },
  danger: { borderColor: colors.dangerBorder, borderWidth: 1 },
  dangerStrong: { borderColor: colors.danger, borderWidth: 1.5 },
  warning: { borderColor: colors.warningBorder, borderWidth: 1 },
};

/**
 * Beyaz kart. `muted` sirasi gelmemis adimi soluklastirir (tasarim: opacity .55),
 * boylece "bir sonraki adim her zaman belli" kurali korunur.
 */
export function Card({ tone = "default", muted = false, padding = spacing.xl, style, children, ...rest }) {
  return (
    <View style={[styles.card, TONE_BORDERS[tone], { padding }, muted && styles.muted, style]} {...rest}>
      {children}
    </View>
  );
}

/** Kart basligi: mono etiket solda, opsiyonel rozet sagda. */
export function CardHeader({ label, badge, badgeTone = "neutral", right }) {
  return (
    <View style={styles.header}>
      <Mono variant="label">{label}</Mono>
      {badge ? <Badge label={badge} tone={badgeTone} /> : null}
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.card,
    gap: spacing.md,
  },
  muted: { opacity: 0.55 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
});
