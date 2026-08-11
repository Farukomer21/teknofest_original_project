import { StyleSheet, View } from "react-native";

import { colors, spacing } from "../../theme";
import { Mono, Text } from "../primitives/Text";

/** "Flow ID · f-8823-teknofest" gibi etiket/deger satiri. */
export function KeyValueRow({ label, value, valueColor = colors.ink }) {
  return (
    <View style={styles.row}>
      <Text variant="caption">{label}</Text>
      <Mono variant="value" color={valueColor}>
        {value}
      </Mono>
    </View>
  );
}

/** Dikey etiket/deger blogu (Profil, Kapsam, Rendition, Bitrate...). */
export function Stat({ label, value, valueColor = colors.ink, style }) {
  return (
    <View style={[styles.stat, style]}>
      <Text variant="tiny">{label}</Text>
      <Mono variant="data" color={valueColor}>
        {value}
      </Mono>
    </View>
  );
}

/** Stat'lari yan yana dizer. */
export function StatRow({ children, gap = spacing.lg, style }) {
  return <View style={[styles.statRow, { gap }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.md },
  stat: { gap: 2 },
  statRow: { flexDirection: "row" },
});
