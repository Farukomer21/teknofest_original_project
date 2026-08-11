import { Pressable, StyleSheet, View } from "react-native";

import { colors, radius, spacing } from "../../theme";
import { Text } from "../primitives/Text";

/** HLS / YouTube kaynak secimi ve Trace filtresi icin ortak segment kontrolu. */
export function SegmentedControl({ options, value, onChange, disabled = false, compact = false, style }) {
  return (
    <View style={[compact ? styles.compactTrack : styles.track, style]}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            style={[
              compact ? styles.compactSegment : styles.segment,
              active && (compact ? styles.compactActive : styles.active),
            ]}
          >
            <Text
              variant={compact ? "tiny" : "bodySm"}
              color={active ? (compact ? colors.white : colors.ink) : colors.inkDisabled}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: "row",
    gap: spacing.xs + 2,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.input,
    padding: spacing.xs,
  },
  segment: { flex: 1, height: 38, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  active: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  compactTrack: { flexDirection: "row", gap: spacing.sm },
  compactSegment: {
    height: 30,
    paddingHorizontal: spacing.md,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
  },
  compactActive: { backgroundColor: colors.ink, borderColor: colors.ink },
});
