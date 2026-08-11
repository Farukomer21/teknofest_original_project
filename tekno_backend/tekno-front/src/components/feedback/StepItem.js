import { StyleSheet, View } from "react-native";

import { colors, spacing } from "../../theme";
import { Spinner } from "../primitives/Spinner";
import { Mono, Text } from "../primitives/Text";

/**
 * "Alt adim" satiri: bekleme ekranlarinda neyin calistigini gosterir.
 * state: done | active | pending | failed
 */
export function StepItem({ label, meta, state = "pending", size = 20 }) {
  return (
    <View style={styles.row}>
      <StepMarker state={state} size={size} />
      <Text variant="bodySm" style={styles.label} color={state === "pending" ? colors.inkDisabled : colors.ink}>
        {label}
      </Text>
      {meta ? <Mono variant="caption">{meta}</Mono> : null}
    </View>
  );
}

function StepMarker({ state, size }) {
  if (state === "active") {
    return <Spinner size={size - 4} color={colors.info} />;
  }
  const box = { width: size, height: size, borderRadius: size / 2 };
  if (state === "done") {
    return (
      <View style={[box, styles.marker, { backgroundColor: colors.successBg }]}>
        <Text variant="tiny" color={colors.success}>
          ✓
        </Text>
      </View>
    );
  }
  if (state === "failed") {
    return (
      <View style={[box, styles.marker, { backgroundColor: colors.dangerBg }]}>
        <Text variant="tiny" color={colors.danger}>
          ✕
        </Text>
      </View>
    );
  }
  return <View style={[box, { backgroundColor: colors.idleBg }]} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  marker: { alignItems: "center", justifyContent: "center" },
  label: { flex: 1 },
});
