import { StyleSheet, View } from "react-native";

import { colors, radius, spacing, tones } from "../../theme";
import { Mono } from "./Text";

/** VERIFIED / REQUESTED / PROCESSING / FAILED / IDLE rozetleri. */
export function Badge({ label, tone = "neutral", style }) {
  const palette = tones[tone];
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }, style]}>
      <Mono variant="badge" color={palette.fg}>
        {label}
      </Mono>
    </View>
  );
}

/** Renkli nokta — satir basinda durum gostergesi. */
export function Dot({ color = colors.inkDisabled, size = 8, style }) {
  return <View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }, style]} />;
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: spacing.sm + 1,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
});
