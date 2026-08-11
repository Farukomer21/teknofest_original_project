import { StyleSheet, View } from "react-native";

import { colors, radius } from "../../theme";

/** Tek renkli ilerleme cubugu. value 0..1 araliginda kirpilir. */
export function ProgressBar({ value = 0, color = colors.accent, track = colors.lineSoft, height = 5, style }) {
  const width = `${Math.min(100, Math.max(0, value * 100))}%`;
  return (
    <View style={[styles.track, { backgroundColor: track, height }, style]}>
      <View style={[styles.fill, { width, backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { borderRadius: radius.pill, overflow: "hidden", width: "100%" },
  fill: { height: "100%", borderRadius: radius.pill },
});
