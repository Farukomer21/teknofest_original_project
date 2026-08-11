import { StyleSheet, View } from "react-native";

import { colors, radius, spacing } from "../../theme";
import { Card } from "../primitives/Card";
import { Mono } from "../primitives/Text";

const STATE_STYLE = {
  earned: { bg: colors.successBg, fg: colors.success },
  lost: { bg: colors.dangerBg, fg: colors.danger },
  pending: { bg: colors.idleBg, fg: colors.inkFaint },
};

/**
 * "CANLI DEMO DURUMU" seridi: yarismacinin sahnede kac puanda oldugunu tek bakista gosterir.
 * items = [{ label: "NV +5", state: "earned" }]
 */
export function ScoreStrip({ items, label = "CANLI DEMO DURUMU", style }) {
  return (
    <Card padding={spacing.lg} style={[styles.card, style]}>
      <Mono variant="label">{label}</Mono>
      <View style={styles.row}>
        {items.map((item) => {
          const palette = STATE_STYLE[item.state];
          return (
            <View key={item.label} style={[styles.chip, { backgroundColor: palette.bg }]}>
              <Mono variant="caption" color={palette.fg}>
                {item.label}
              </Mono>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm + 1 },
  row: { flexDirection: "row", gap: spacing.sm },
  chip: { flex: 1, borderRadius: radius.tile, paddingVertical: spacing.sm + 2, alignItems: "center" },
});
