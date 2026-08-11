import { StyleSheet, TextInput, View } from "react-native";

import { colors, controlHeight, fonts, radius, spacing } from "../../theme";
import { Card } from "../primitives/Card";
import { Mono, Text } from "../primitives/Text";

/**
 * MSISDN girdisi. Ulke kodu sabit (+90), govde "539 000 00 20" olarak gruplanir.
 * Hata durumunda cerceve kirmizi olur ve sagda ✕ gorunur.
 */
export function PhoneField({ value, onChangeText, invalid = false, editable = true, hint }) {
  return (
    <Card tone="default" style={styles.wrapper} padding={spacing.xl}>
      <Mono variant="label">MSISDN</Mono>

      <View style={[styles.field, invalid && styles.fieldInvalid, !editable && styles.fieldDisabled]}>
        <Mono variant="metricSm" color={colors.inkFaint} style={styles.prefix}>
          +90
        </Mono>
        <View style={styles.separator} />
        <TextInput
          value={value}
          onChangeText={(next) => onChangeText(formatNational(next))}
          editable={editable}
          keyboardType="number-pad"
          maxLength={13}
          placeholder="5XX XXX XX XX"
          placeholderTextColor={colors.inkGhost}
          accessibilityLabel="Telefon numarası"
          style={styles.input}
        />
        {invalid ? (
          <Text variant="strong" color={colors.danger}>
            ✕
          </Text>
        ) : null}
      </View>

      {hint ? <Text variant="caption">{hint}</Text> : null}
    </Card>
  );
}

/** "5390000020" -> "539 000 00 20" */
export function formatNational(input) {
  const digits = input.replace(/\D/g, "").slice(0, 10);
  const groups = [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6, 8), digits.slice(8, 10)];
  return groups.filter(Boolean).join(" ");
}

/** Girdiyi backend'in bekledigi E.164 formatina cevirir. */
export function toE164(national) {
  return `+90${national.replace(/\D/g, "")}`;
}

/** 10 haneli ve 5 ile baslayan numara gecerlidir. */
export function isValidNational(national) {
  const digits = national.replace(/\D/g, "");
  return digits.length === 10 && digits.startsWith("5");
}

const styles = StyleSheet.create({
  wrapper: { backgroundColor: colors.surface },
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: radius.input,
    paddingHorizontal: spacing.lg,
    height: controlHeight.lg,
  },
  fieldInvalid: { borderColor: colors.danger },
  fieldDisabled: { borderColor: colors.line, backgroundColor: colors.surface },
  prefix: { fontSize: 16 },
  separator: { width: 1, height: 22, backgroundColor: colors.line },
  input: {
    flex: 1,
    fontFamily: fonts.monoMedium,
    fontSize: 17,
    letterSpacing: 0.68,
    color: colors.ink,
    padding: 0,
  },
});
