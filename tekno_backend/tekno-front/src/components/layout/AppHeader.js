import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, View } from "react-native";

import { colors, radius, spacing } from "../../theme";
import { Mono, Text } from "../primitives/Text";

/**
 * Uygulama ust bari: logo + dogrulanmis numara + cikis.
 * Logoya uzun basmak sahne kontrol panelini acar (jurili demoda hata durumlarini gostermek icin).
 */
export function AppHeader({ phoneNumber, onSignOut, onOpenScenario, onBack, mode }) {
  return (
    <View style={styles.header}>
      <View style={styles.left}>
        {/* Yigin ekranlarinda (Stream / Upload) geri donus. Sekmelerde gizli. */}
        {onBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Geri dön"
            onPress={onBack}
            hitSlop={12}
            style={({ pressed }) => pressed && { opacity: 0.6 }}
          >
            <Ionicons name="chevron-back" size={22} color={colors.ink} />
          </Pressable>
        ) : null}

        <Pressable style={styles.brand} onLongPress={onOpenScenario} delayLongPress={600}>
          <View style={styles.logo}>
            <Text variant="tiny" color={colors.ink} style={styles.logoGlyph}>
              ◈
            </Text>
          </View>
          <Text variant="strong">Target</Text>
        </Pressable>

        {/* Backend hangi gateway'e bagli. Yalnizca mock'ta gorunur — sahnede
            yanlis modda oldugumuzu fark etmemek en kotu senaryo. */}
        {mode === "mock" ? (
          <View style={styles.modeTag}>
            <Mono variant="caption" color={colors.accentText}>
              MOCK
            </Mono>
          </View>
        ) : null}
      </View>

      <View style={styles.right}>
        <Mono variant="value" color={colors.inkFaint}>
          {phoneNumber}
        </Mono>
        <Pressable accessibilityRole="button" accessibilityLabel="Çıkış yap" onPress={onSignOut} hitSlop={12}>
          <Text variant="strong" color={colors.inkDisabled}>
            ⏻
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Sekme basligi: solda ad (+ rozet), sagda tek aksiyon. */
export function TabHeader({ title, badge, action }) {
  return (
    <View style={styles.header}>
      <View style={styles.brand}>
        <Text variant="heading">{title}</Text>
        {badge}
      </View>
      {action}
    </View>
  );
}

/** Ust bardaki kare ikon butonu (yenile vb.). */
export function IconAction({ glyph, onPress, accessibilityLabel }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.iconAction, pressed && { opacity: 0.6 }]}
    >
      <Text variant="bodySm" color={colors.inkMuted}>
        {glyph}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg + 4,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
    backgroundColor: colors.card,
  },
  left: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  modeTag: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.warningBg,
    borderWidth: 1,
    borderColor: colors.warningBorder,
  },
  brand: { flexDirection: "row", alignItems: "center", gap: spacing.sm + 2 },
  logo: {
    width: 26,
    height: 26,
    borderRadius: radius.tile - 2,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  logoGlyph: { fontSize: 12 },
  right: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  iconAction: {
    width: 34,
    height: 34,
    borderRadius: radius.tile,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
  },
});
