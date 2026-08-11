import { Pressable, StyleSheet, View } from "react-native";

import { colors, controlHeight, fonts, radius, spacing } from "../../theme";
import { Spinner } from "./Spinner";
import { Text } from "./Text";

/**
 * Tek buton bileseni, tasarim dokumanindaki bes varyant:
 * primary (murekkep), accent (sari), secondary (cerceve), danger (kirmizi cerceve), quiet (soluk).
 * `loading` durumunda otomatik olarak devre disi + spinner'li "…" hali alir.
 */
const VARIANTS = {
  primary: { container: { backgroundColor: colors.ink }, label: colors.white, weight: fonts.semibold },
  accent: { container: { backgroundColor: colors.accent }, label: colors.ink, weight: fonts.semibold },
  secondary: {
    container: { borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: "transparent" },
    label: colors.ink,
    weight: fonts.medium,
  },
  danger: {
    container: { borderWidth: 1, borderColor: colors.dangerBorder, backgroundColor: "transparent" },
    label: colors.danger,
    weight: fonts.medium,
  },
  quiet: {
    container: { borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: "transparent" },
    label: colors.inkMuted,
    weight: fonts.medium,
  },
};

const SIZES = {
  sm: { height: controlHeight.sm, fontSize: 14, radius: radius.button },
  md: { height: controlHeight.md, fontSize: 15, radius: radius.button },
  lg: { height: controlHeight.lg, fontSize: 16, radius: radius.buttonLg },
};

export function Button({
  title,
  onPress,
  variant = "primary",
  size = "lg",
  loading = false,
  disabled = false,
  loadingTitle,
  style,
  ...rest
}) {
  const tone = VARIANTS[variant];
  const dims = SIZES[size];
  const inactive = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        tone.container,
        { height: dims.height, borderRadius: dims.radius },
        inactive && styles.inactive,
        pressed && styles.pressed,
        style,
      ]}
      {...rest}
    >
      {loading ? <Spinner size={14} color={colors.inkDisabled} /> : null}
      <Text
        style={{ fontFamily: tone.weight, fontSize: dims.fontSize }}
        color={inactive ? colors.inkDisabled : tone.label}
      >
        {loading ? loadingTitle || title : title}
      </Text>
    </Pressable>
  );
}

/** Butonlari yan yana dizmek icin; ilk cocuk sol, ikincisi sag. */
export function ButtonRow({ children, style }) {
  return <View style={[styles.row, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.xxl,
  },
  inactive: { backgroundColor: colors.disabledBg, borderColor: colors.line },
  pressed: { opacity: 0.72 },
  row: { flexDirection: "row", gap: spacing.sm + 2 },
});
