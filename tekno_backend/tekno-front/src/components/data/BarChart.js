import { Fragment } from "react";
import { StyleSheet, View } from "react-native";

import { colors, spacing } from "../../theme";

/**
 * Minik cubuk grafigi: bant genisligi olcumleri ve backend saglik kontrolleri.
 * `bars` = [{ value: 0..1, color }] — renk karari cagirana ait, bilesen sadece cizer.
 * `markerIndex` verilirse o cubugun soluna dikey bir cizgi konur (ornegin QoD ani).
 */
export function BarChart({ bars, height = 42, gap = 3, markerIndex = null, style }) {
  return (
    <View style={[styles.chart, { height, gap }, style]}>
      {bars.map((bar, index) => (
        <Fragment key={index}>
          {index === markerIndex ? <View style={styles.marker} /> : null}
          <View
            style={[
              styles.bar,
              {
                height: `${Math.min(100, Math.max(4, bar.value * 100))}%`,
                backgroundColor: bar.color || colors.line,
              },
            ]}
          />
        </Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { flexDirection: "row", alignItems: "flex-end" },
  bar: { flex: 1, borderRadius: 2, minWidth: spacing.xs - 2 },
  marker: { width: 2, height: "100%", borderRadius: 1, backgroundColor: colors.accent },
});
